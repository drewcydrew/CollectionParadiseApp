/**
 * PieChartGenerator.ts
 * Generates SVG strings and client-side JS for pie chart HTML export.
 */

export interface PieChartDataPoint {
  name: string;
  value: number;
  color: string;
  originalData?: any;
}

function polarToCartesian(
  centerX: number,
  centerY: number,
  radius: number,
  angleInDegrees: number,
) {
  const angleInRadians = ((angleInDegrees - 90) * Math.PI) / 180.0;
  return {
    x: centerX + radius * Math.cos(angleInRadians),
    y: centerY + radius * Math.sin(angleInRadians),
  };
}

function describeArc(
  x: number,
  y: number,
  radius: number,
  startAngle: number,
  endAngle: number,
) {
  const start = polarToCartesian(x, y, radius, endAngle);
  const end = polarToCartesian(x, y, radius, startAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? "0" : "1";

  return [
    "M",
    x,
    y,
    "L",
    start.x,
    start.y,
    "A",
    radius,
    radius,
    0,
    largeArcFlag,
    0,
    end.x,
    end.y,
    "Z",
  ].join(" ");
}

function escapePayload(obj: any): string {
  return JSON.stringify(obj).replace(/"/g, "&quot;");
}

function buildPieStage(content: string): string {
  return `
<div class="pie-chart-stage">
  ${content}
  <div class="pie-chart-tooltip pie-chart-tooltip-hidden" aria-hidden="true"></div>
</div>`;
}

/**
 * Generates an SVG string for a pie chart based on the provided data.
 */
export function generatePieChartSvg(pieChartData: PieChartDataPoint[]): string {
  const centerX = 200;
  const centerY = 210;
  const radius = 110;
  const fontFamily =
    '"GothamRounded-Book", "Roboto", -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif';

  if (pieChartData.length === 0) {
    return buildPieStage(`
<svg width="100%" height="100%" viewBox="0 0 400 500" preserveAspectRatio="xMidYMid meet">
  <text x="200" y="240" text-anchor="middle" fill="var(--text-primary)" font-family="${fontFamily}">No data to display</text>
</svg>`);
  }

  if (pieChartData.length === 1) {
    const item = pieChartData[0];
    const fillColor = item.color || getDefaultColor(item.name);
    const payload = escapePayload({
      name: item.name,
      value: item.value,
      percentage: 100,
      color: fillColor,
      originalData: item.originalData || null,
    });

    return buildPieStage(`
<svg width="100%" height="100%" viewBox="0 0 400 500" preserveAspectRatio="xMidYMid meet">
  <text x="200" y="42" text-anchor="middle" fill="var(--text-primary)" font-size="18" font-weight="700" font-family="${fontFamily}">Activity Timeline</text>
  <circle cx="${centerX}" cy="${centerY}" r="${radius}" fill="${fillColor}" stroke="#fff" stroke-width="2" data-pie-tooltip="${payload}" onmouseenter="showPieTooltip(event,this)" onmousemove="movePieTooltip(event,this)" onmouseleave="hidePieTooltip(this)" />
  <circle cx="${centerX}" cy="${centerY}" r="${Math.max(radius * 0.7, 1)}" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="1" />
  <line x1="${centerX + radius}" y1="${centerY}" x2="${centerX + radius + 25}" y2="${centerY}" stroke="var(--text-primary)" stroke-width="1" opacity="0.5" />
  <text x="${centerX + radius + 30}" y="${centerY}" text-anchor="start" dominant-baseline="middle" font-size="12" fill="var(--text-primary)" font-family="${fontFamily}">${item.name}: 100.0%</text>
</svg>`);
  }

  const total = pieChartData.reduce((sum, item) => sum + item.value, 0);
  const slices = pieChartData.map((item) => ({
    ...item,
    percentage: total > 0 ? (item.value / total) * 100 : 0,
    startAngle: 0,
    endAngle: 0,
  }));

  let currentAngle = 0;
  slices.forEach((slice) => {
    slice.startAngle = currentAngle;
    slice.endAngle = currentAngle + (slice.percentage / 100) * 360;
    currentAngle = slice.endAngle;
  });

  const svgElements: string[] = [];

  slices.forEach((slice) => {
    if (slice.value === 0) return;

    const fillColor = slice.color || getDefaultColor(slice.name);
    const pathData = describeArc(
      centerX,
      centerY,
      radius,
      slice.startAngle,
      slice.endAngle,
    );

    const payload = escapePayload({
      name: slice.name,
      value: slice.value,
      percentage: slice.percentage,
      color: fillColor,
      originalData: slice.originalData || null,
    });

    svgElements.push(
      `<path d="${pathData}" fill="${fillColor}" stroke="#fff" stroke-width="2" data-pie-tooltip="${payload}" onmouseenter="showPieTooltip(event,this)" onmousemove="movePieTooltip(event,this)" onmouseleave="hidePieTooltip(this)"></path>`,
    );

    if (slice.percentage >= 5) {
      const midAngle = (slice.startAngle + slice.endAngle) / 2;
      const labelDistance = radius + 40;
      const arrowStartDistance = radius + 5;
      const arrowEndDistance = radius + 35;

      const labelPos = polarToCartesian(
        centerX,
        centerY,
        labelDistance,
        midAngle,
      );
      const arrowStart = polarToCartesian(
        centerX,
        centerY,
        arrowStartDistance,
        midAngle,
      );
      const arrowEnd = polarToCartesian(
        centerX,
        centerY,
        arrowEndDistance,
        midAngle,
      );

      const textAnchor = labelPos.x > centerX ? "start" : "end";

      svgElements.push(
        `<line x1="${arrowStart.x}" y1="${arrowStart.y}" x2="${arrowEnd.x}" y2="${arrowEnd.y}" stroke="var(--text-primary)" stroke-width="1" opacity="0.5" />`,
        `<text x="${labelPos.x}" y="${labelPos.y - 6}" text-anchor="${textAnchor}" dominant-baseline="middle" font-size="13" fill="var(--text-primary)" font-family="${fontFamily}">${slice.name}</text>`,
        `<text x="${labelPos.x}" y="${labelPos.y + 8}" text-anchor="${textAnchor}" dominant-baseline="middle" font-size="11" fill="var(--text-primary)" opacity="0.8" font-family="${fontFamily}">${slice.percentage.toFixed(1)}%</text>`,
      );
    }
  });

  return buildPieStage(`
<svg width="100%" height="100%" viewBox="0 0 400 500" preserveAspectRatio="xMidYMid meet">
  <text x="200" y="42" text-anchor="middle" fill="var(--text-primary)" font-size="18" font-weight="700" font-family="${fontFamily}">Activity Timeline</text>
  ${svgElements.join("\n  ")}
</svg>`);
}

/**
 * Generates client-side JavaScript for rendering pie charts.
 */
export function generatePieChartClientScript(): string {
  return `
function polarToCartesian(centerX, centerY, radius, angleInDegrees) {
  const angleInRadians = ((angleInDegrees - 90) * Math.PI) / 180.0;
  return {
    x: centerX + radius * Math.cos(angleInRadians),
    y: centerY + radius * Math.sin(angleInRadians),
  };
}

function describeArc(x, y, radius, startAngle, endAngle) {
  const start = polarToCartesian(x, y, radius, endAngle);
  const end = polarToCartesian(x, y, radius, startAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? "0" : "1";
  return ["M", x, y, "L", start.x, start.y, "A", radius, radius, 0, largeArcFlag, 0, end.x, end.y, "Z"].join(" ");
}

function escapePayload(obj) {
  return JSON.stringify(obj).replace(/"/g, '&quot;');
}

function formatPieTooltipValue(value) {
  return Number(value || 0).toLocaleString();
}

function getPieTooltipContent(item) {
  const original = item && item.originalData ? item.originalData : {};
  const totalItems = typeof original.count === 'number' ? original.count : item.value;
  const totalCheckouts = typeof original.totalCharges === 'number' ? original.totalCharges : 0;
  const totalPrice = typeof original.totalPrice === 'number' ? original.totalPrice : 0;
  const avgPrice = typeof original.averagePrice === 'number'
    ? original.averagePrice
    : (totalItems > 0 ? totalPrice / totalItems : 0);
  const avgCheckouts = totalItems > 0 ? totalCheckouts / totalItems : 0;
  const avgPricePerCheckout = totalCheckouts > 0 ? avgPrice / avgCheckouts : 0;
  const formatDate = (date) => {
    if (!date) return null;
    const parsed = new Date(date);
    if (isNaN(parsed.getTime())) return null;
    return (parsed.getMonth() + 1) + '/' + parsed.getDate() + '/' + parsed.getFullYear();
  };
  const earliest = formatDate(original.earliestDate);
  const latest = formatDate(original.latestDate);

  return '<div class="pie-tooltip-card">' +
      '<div class="pie-tooltip-title">' + item.name + '</div>' +
      '<div class="pie-tooltip-primary">' +
        '<span class="pie-tooltip-swatch" style="background:' + (item.color || '#4285F4') + '"></span>' +
        '<span class="pie-tooltip-primary-value">' + formatPieTooltipValue(item.value) + '</span>' +
        '<span class="pie-tooltip-primary-label">Items</span>' +
      '</div>' +
      '<div class="pie-tooltip-grid">' +
        '<div class="pie-tooltip-row"><span>Checkouts</span><strong>' + formatPieTooltipValue(totalCheckouts) + '</strong></div>' +
        '<div class="pie-tooltip-row"><span>Price</span><strong>$' + totalPrice.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 }) + '</strong></div>' +
        '<div class="pie-tooltip-row"><span>Price/C.O.</span><strong>' + (totalCheckouts > 0 ? ('$' + avgPricePerCheckout.toFixed(2)) : 'N/A') + '</strong></div>' +
      '</div>' +
      ((earliest || latest) ? ('<div class="pie-tooltip-dates">' + (earliest || 'N/A') + ' → ' + (latest || 'N/A') + '</div>') : '') +
    '</div>';
}

function getPieStage(element) {
  return element && element.closest ? element.closest('.pie-chart-stage') : null;
}

function showPieTooltip(event, element) {
  const stage = getPieStage(element);
  if (!stage) return;
  const tooltip = stage.querySelector('.pie-chart-tooltip');
  if (!tooltip) return;
  const payload = element.getAttribute('data-pie-tooltip');
  if (!payload) return;

  let item;
  try {
    item = JSON.parse(payload.replace(/&quot;/g, '"'));
  } catch (error) {
    return;
  }

  tooltip.innerHTML = getPieTooltipContent(item);
  tooltip.classList.remove('pie-chart-tooltip-hidden');
  movePieTooltip(event, element);
}

function movePieTooltip(event, element) {
  const stage = getPieStage(element);
  if (!stage) return;
  const tooltip = stage.querySelector('.pie-chart-tooltip');
  if (!tooltip || tooltip.classList.contains('pie-chart-tooltip-hidden')) return;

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

function hidePieTooltip(element) {
  const stage = getPieStage(element);
  if (!stage) return;
  const tooltip = stage.querySelector('.pie-chart-tooltip');
  if (!tooltip) return;
  tooltip.classList.add('pie-chart-tooltip-hidden');
  tooltip.innerHTML = '';
}

function generatePieChartSvg(data, displayMode, valueType) {
  // Recompute values from originalData based on displayMode/valueType
  var effectiveData = (data || []).map(function(item) {
    var d = item.originalData || {};
    var count = typeof d.count === 'number' ? d.count : (typeof item.value === 'number' ? item.value : 0);
    var totalCharges = typeof d.totalCharges === 'number' ? d.totalCharges : 0;
    var totalPrice = typeof d.totalPrice === 'number' ? d.totalPrice : 0;
    var onLoan = typeof d.onLoan === 'number' ? d.onLoan : 0;
    var value = item.value;
    if (displayMode === 'items') {
      value = count;
    } else if (displayMode === 'checkouts') {
      value = valueType === 'average' ? (count > 0 ? totalCharges / count : 0) : totalCharges;
    } else if (displayMode === 'price') {
      value = valueType === 'average' ? (count > 0 ? totalPrice / count : 0) : totalPrice;
    } else if (displayMode === 'onLoanPercent') {
      value = count > 0 ? (onLoan / count) * 100 : 0;
    } else if (displayMode === 'pricePerCheckout') {
      value = totalCharges > 0 ? totalPrice / totalCharges : 0;
    }
    return Object.assign({}, item, { value: value });
  });
  const centerX = 200;
  const centerY = 210;
  const radius = 110;
  const fontFamily = '"GothamRounded-Book", "Roboto", -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif';

  if (!effectiveData.length) {
    return '<div class="pie-chart-stage"><svg width="100%" height="100%" viewBox="0 0 400 500" preserveAspectRatio="xMidYMid meet"><text x="200" y="240" text-anchor="middle" fill="var(--text-primary)" font-family="' + fontFamily + '">No data to display</text></svg><div class="pie-chart-tooltip pie-chart-tooltip-hidden" aria-hidden="true"></div></div>';
  }

  if (effectiveData.length === 1) {
    const item = effectiveData[0];
    const fillColor = item.color || getDefaultColor(item.name);
    const payload = escapePayload({
      name: item.name,
      value: item.value,
      percentage: 100,
      color: fillColor,
      originalData: item.originalData || null,
    });

    return '<div class="pie-chart-stage"><svg width="100%" height="100%" viewBox="0 0 400 500" preserveAspectRatio="xMidYMid meet">' +
      '<text x="200" y="42" text-anchor="middle" fill="var(--text-primary)" font-size="18" font-weight="700" font-family="' + fontFamily + '">Activity Timeline</text>' +
      '<circle cx="' + centerX + '" cy="' + centerY + '" r="' + radius + '" fill="' + fillColor + '" stroke="#fff" stroke-width="2" data-pie-tooltip="' + payload + '" onmouseenter="showPieTooltip(event,this)" onmousemove="movePieTooltip(event,this)" onmouseleave="hidePieTooltip(this)" />' +
      '<circle cx="' + centerX + '" cy="' + centerY + '" r="' + Math.max(radius * 0.7, 1) + '" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="1" />' +
      '<line x1="' + (centerX + radius) + '" y1="' + centerY + '" x2="' + (centerX + radius + 25) + '" y2="' + centerY + '" stroke="var(--text-primary)" stroke-width="1" opacity="0.5" />' +
      '<text x="' + (centerX + radius + 30) + '" y="' + centerY + '" text-anchor="start" dominant-baseline="middle" font-size="12" fill="var(--text-primary)" font-family="' + fontFamily + '">' + item.name + ': 100.0%</text>' +
      '</svg><div class="pie-chart-tooltip pie-chart-tooltip-hidden" aria-hidden="true"></div></div>';
  }

  const total = effectiveData.reduce((sum, item) => sum + item.value, 0);
  const slices = effectiveData.map((item) => ({
    ...item,
    percentage: total > 0 ? (item.value / total) * 100 : 0,
    startAngle: 0,
    endAngle: 0,
  }));

  let currentAngle = 0;
  slices.forEach((slice) => {
    slice.startAngle = currentAngle;
    slice.endAngle = currentAngle + (slice.percentage / 100) * 360;
    currentAngle = slice.endAngle;
  });

  const elements = [];
  slices.forEach((slice) => {
    if (slice.value === 0) return;

    const fillColor = slice.color || getDefaultColor(slice.name);
    const pathData = describeArc(centerX, centerY, radius, slice.startAngle, slice.endAngle);
    const payload = escapePayload({
      name: slice.name,
      value: slice.value,
      percentage: slice.percentage,
      color: fillColor,
      originalData: slice.originalData || null,
    });

    elements.push(
      '<path d="' + pathData + '" fill="' + fillColor + '" stroke="#fff" stroke-width="2" data-pie-tooltip="' + payload + '" onmouseenter="showPieTooltip(event,this)" onmousemove="movePieTooltip(event,this)" onmouseleave="hidePieTooltip(this)"></path>',
    );

    if (slice.percentage >= 5) {
      const midAngle = (slice.startAngle + slice.endAngle) / 2;
      const labelDistance = radius + 40;
      const arrowStartDistance = radius + 5;
      const arrowEndDistance = radius + 35;
      const labelPos = polarToCartesian(centerX, centerY, labelDistance, midAngle);
      const arrowStart = polarToCartesian(centerX, centerY, arrowStartDistance, midAngle);
      const arrowEnd = polarToCartesian(centerX, centerY, arrowEndDistance, midAngle);
      const textAnchor = labelPos.x > centerX ? 'start' : 'end';

      elements.push(
        '<line x1="' + arrowStart.x + '" y1="' + arrowStart.y + '" x2="' + arrowEnd.x + '" y2="' + arrowEnd.y + '" stroke="var(--text-primary)" stroke-width="1" opacity="0.5" />',
        '<text x="' + labelPos.x + '" y="' + (labelPos.y - 6) + '" text-anchor="' + textAnchor + '" dominant-baseline="middle" font-size="13" fill="var(--text-primary)" font-family="' + fontFamily + '">' + slice.name + '</text>',
        '<text x="' + labelPos.x + '" y="' + (labelPos.y + 8) + '" text-anchor="' + textAnchor + '" dominant-baseline="middle" font-size="11" fill="var(--text-primary)" opacity="0.8" font-family="' + fontFamily + '">' + slice.percentage.toFixed(1) + '%</text>',
      );
    }
  });

  return '<div class="pie-chart-stage"><svg width="100%" height="100%" viewBox="0 0 400 500" preserveAspectRatio="xMidYMid meet"><text x="200" y="42" text-anchor="middle" fill="var(--text-primary)" font-size="18" font-weight="700" font-family="' + fontFamily + '">Activity Timeline</text>' +
    elements.join('') +
    '</svg><div class="pie-chart-tooltip pie-chart-tooltip-hidden" aria-hidden="true"></div></div>';

  function getDefaultColor(name) {
    const colors = ["#4285F4", "#EA4335", "#FBBC05", "#34A853", "#FF6D01", "#46BDC6", "#7B48C8", "#E91E63", "#9C27B0", "#673AB7"];
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
      hash += name.charCodeAt(i);
    }
    return colors[hash % colors.length];
  }
}
`;
}

/**
 * Gets a default color based on a category name.
 */
export function getDefaultColor(category: string): string {
  const colors = [
    "#4285F4",
    "#EA4335",
    "#FBBC05",
    "#34A853",
    "#FF6D01",
    "#46BDC6",
    "#7B48C8",
    "#E91E63",
    "#9C27B0",
    "#673AB7",
  ];

  const hash = category
    .split("")
    .reduce((acc, char) => acc + char.charCodeAt(0), 0);
  return colors[hash % colors.length];
}