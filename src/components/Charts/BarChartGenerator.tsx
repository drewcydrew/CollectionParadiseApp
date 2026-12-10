/**
 * CheckoutsChartGenerator.ts
 * Generates SVG + client-side JS for the exported horizontal checkouts bar chart.
 */

export interface CheckoutsChartDataPoint {
  category: string;
  totalCharges: number;
  color: string;
  count?: number;
  earliestDate?: Date | string;
  latestDate?: Date | string;
  totalPrice?: number;
  averagePrice?: number;
  available?: number;
  onLoan?: number;
}

function escapePayload(obj: any): string {
  return JSON.stringify(obj).replace(/"/g, "&quot;");
}

function buildBarStage(content: string): string {
  return `
<div class="bar-chart-stage">
  ${content}
  <div class="bar-chart-tooltip bar-chart-tooltip-hidden" aria-hidden="true"></div>
</div>`;
}

function truncateBarLabel(label: string, maxLength: number): string {
  return label.length > maxLength
    ? `${label.substring(0, maxLength - 1)}…`
    : label;
}

function getItemDisplayValue(
  item: CheckoutsChartDataPoint,
  displayMode: string,
  valueType: string,
): number {
  const totalItems = item.count ?? 0;
  const totalCheckouts = item.totalCharges ?? 0;
  const totalPrice = item.totalPrice ?? 0;
  const averagePrice = item.averagePrice ?? 0;
  const onLoan = item.onLoan ?? 0;
  const onLoanPct = totalItems > 0 ? (onLoan / totalItems) * 100 : 0;
  const checkoutsPerItem = totalItems > 0 ? totalCheckouts / totalItems : 0;
  const pricePerCheckout = totalCheckouts > 0 ? totalPrice / totalCheckouts : 0;

  if (displayMode === "items") return totalItems;
  if (displayMode === "checkouts")
    return valueType === "total" ? totalCheckouts : checkoutsPerItem;
  if (displayMode === "price")
    return valueType === "total" ? totalPrice : averagePrice;
  if (displayMode === "onLoanPercent") return onLoanPct;
  if (displayMode === "pricePerCheckout") return pricePerCheckout;
  return totalCheckouts;
}

function getCheckoutsAxisLabel(displayMode: string, valueType: string): string {
  if (displayMode === "onLoanPercent") return "On-Loan %";
  if (displayMode === "pricePerCheckout") return "Price/Checkout";
  const labels: Record<string, string> = {
    items: "Items",
    checkouts: "Checkouts",
    price: "Price",
  };
  const prefix = valueType === "total" ? "Total" : "Average";
  return `${prefix} ${labels[displayMode] ?? "Value"}`;
}

function formatCheckoutsDisplayValue(
  value: number,
  displayMode: string,
  valueType: string,
): string {
  if (displayMode === "price" || displayMode === "pricePerCheckout") {
    return `$${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  if (displayMode === "onLoanPercent") return `${value.toFixed(1)}%`;
  if (displayMode === "checkouts" && valueType === "average")
    return value.toFixed(2);
  return Math.round(value).toLocaleString();
}

/**
 * Generates an SVG string for a horizontal bar chart of checkouts.
 */
export function generateCheckoutsChartSvg(
  data: CheckoutsChartDataPoint[],
  displayMode = "checkouts",
  valueType = "total",
): string {
  const fontFamily =
    '"GothamRounded-Book", "Roboto", -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif';
  const chartWidth = 760;

  if (!data.length) {
    return buildBarStage(`
<svg width="100%" height="260" viewBox="0 0 760 260" preserveAspectRatio="xMidYMid meet">
  <text x="380" y="130" text-anchor="middle" fill="var(--text-primary)" font-size="16" font-family="${fontFamily}">No checkout data</text>
</svg>`);
  }

  const chartData = [...data].sort(
    (a, b) =>
      getItemDisplayValue(b, displayMode, valueType) -
      getItemDisplayValue(a, displayMode, valueType),
  );

  const barHeight = 30;
  const barGap = 20;
  const topPadding = 30;
  const leftPadding = 170;
  const rightPadding = 110;
  const bottomPadding = 44;
  const numBars = chartData.length;
  const chartHeight =
    topPadding +
    bottomPadding +
    numBars * barHeight +
    (numBars > 0 ? (numBars - 1) * barGap : 0);

  const maxValue = chartData.reduce(
    (max, item) =>
      Math.max(max, getItemDisplayValue(item, displayMode, valueType)),
    0,
  );
  const xMax = Math.ceil(maxValue * 1.1) || 1;
  const totalWidth = chartWidth - leftPadding - rightPadding;

  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => ({
    x: leftPadding + t * totalWidth,
    value: Math.round(xMax * t),
  }));

  const svgContent: string[] = [];

  svgContent.push(
    ...ticks
      .map((tick) => [
        `<line x1="${tick.x}" y1="${topPadding - 6}" x2="${tick.x}" y2="${chartHeight - bottomPadding}" stroke="var(--border-color)" stroke-width="1" stroke-dasharray="4,4" opacity="0.55" />`,
        `<text x="${tick.x}" y="${chartHeight - bottomPadding + 18}" text-anchor="middle" fill="var(--text-secondary)" font-size="11" font-family="${fontFamily}">${formatCheckoutsDisplayValue(tick.value, displayMode, valueType)}</text>`,
      ])
      .flat(),
  );

  // Axis mode label
  svgContent.push(
    `<text x="${leftPadding + totalWidth / 2}" y="${chartHeight - bottomPadding + 36}" text-anchor="middle" fill="var(--text-secondary)" font-size="11" font-family="${fontFamily}">${getCheckoutsAxisLabel(displayMode, valueType)}</text>`,
  );

  chartData.forEach((item, idx) => {
    const y = topPadding + idx * (barHeight + barGap);
    const displayValue = getItemDisplayValue(item, displayMode, valueType);
    const width = Math.max((displayValue / xMax) * totalWidth, 2);
    const barX = leftPadding;
    const labelY = y + barHeight / 2 + 4;
    const formattedValue = formatCheckoutsDisplayValue(
      displayValue,
      displayMode,
      valueType,
    );
    const cpi =
      displayMode === "checkouts" &&
      valueType === "total" &&
      typeof item.count === "number" &&
      item.count > 0
        ? item.totalCharges / item.count
        : 0;

    const payload = escapePayload({
      category: item.category,
      value: item.totalCharges,
      color: item.color,
      originalData: item,
    });

    svgContent.push(
      `<text x="${leftPadding - 10}" y="${labelY}" text-anchor="end" fill="var(--text-primary)" font-size="12" font-family="${fontFamily}">${truncateBarLabel(item.category, 24)}</text>`,
      `<rect x="${barX}" y="${y}" width="${width}" height="${barHeight}" rx="4" ry="4" fill="${item.color || "#4285F4"}" data-bar-tooltip="${payload}" onmouseenter="showBarTooltip(event,this)" onmousemove="moveBarTooltip(event,this)" onmouseleave="hideBarTooltip(this)"></rect>`,
      `<text x="${Math.min(barX + width + 8, chartWidth - rightPadding + 28)}" y="${labelY}" text-anchor="start" fill="var(--text-primary)" font-size="12" font-family="${fontFamily}">${formattedValue}</text>`,
      cpi > 0
        ? `<text x="${Math.min(barX + width + 8, chartWidth - rightPadding + 28)}" y="${labelY + 11}" text-anchor="start" fill="var(--text-secondary)" font-size="10" font-family="${fontFamily}">${cpi.toFixed(2)} c/i</text>`
        : "",
    );
  });

  svgContent.push(
    `<line x1="${leftPadding}" y1="${chartHeight - bottomPadding}" x2="${chartWidth - rightPadding}" y2="${chartHeight - bottomPadding}" stroke="var(--border-color)" stroke-width="1.5" />`,
  );

  return buildBarStage(`
<svg width="100%" height="${chartHeight}" viewBox="0 0 ${chartWidth} ${chartHeight}" preserveAspectRatio="xMidYMid meet">
  ${svgContent.join("\n  ")}
</svg>`);
}

/**
 * Generates client-side JavaScript for rendering checkouts charts.
 */
export function generateCheckoutsChartClientScript(): string {
  return `
function escapeBarPayload(obj) {
  return JSON.stringify(obj).replace(/"/g, '&quot;');
}

function truncateBarLabel(label, maxLength) {
  return label.length > maxLength ? (label.substring(0, maxLength - 1) + '…') : label;
}

function getBarTooltipContent(item) {
  const original = item && item.originalData ? item.originalData : {};
  const totalCheckouts = Number(item && item.value ? item.value : 0);
  const count = typeof original.count === 'number' ? original.count : 0;
  const totalPrice = typeof original.totalPrice === 'number' ? original.totalPrice : 0;
  const checkoutsPerItem = count > 0 ? totalCheckouts / count : 0;
  const pricePerCheckout = totalCheckouts > 0 ? totalPrice / totalCheckouts : 0;

  return '<div class="bar-tooltip-card">' +
    '<div class="bar-tooltip-title">' + (item.category || 'Category') + '</div>' +
    '<div class="bar-tooltip-primary">' +
      '<span class="bar-tooltip-swatch" style="background:' + (item.color || '#4285F4') + '"></span>' +
      '<span class="bar-tooltip-primary-value">' + totalCheckouts.toLocaleString() + '</span>' +
      '<span class="bar-tooltip-primary-label">Checkouts</span>' +
    '</div>' +
    '<div class="bar-tooltip-grid">' +
      '<div class="bar-tooltip-row"><span>Items</span><strong>' + (count > 0 ? count.toLocaleString() : 'N/A') + '</strong></div>' +
      '<div class="bar-tooltip-row"><span>Checkouts/Item</span><strong>' + (count > 0 ? checkoutsPerItem.toFixed(2) : 'N/A') + '</strong></div>' +
      '<div class="bar-tooltip-row"><span>Price/Checkout</span><strong>' + (pricePerCheckout > 0 ? ('$' + pricePerCheckout.toFixed(2)) : 'N/A') + '</strong></div>' +
    '</div>' +
  '</div>';
}

function getBarStage(element) {
  return element && element.closest ? element.closest('.bar-chart-stage') : null;
}

function showBarTooltip(event, element) {
  const stage = getBarStage(element);
  if (!stage) return;
  const tooltip = stage.querySelector('.bar-chart-tooltip');
  if (!tooltip) return;
  const payload = element.getAttribute('data-bar-tooltip');
  if (!payload) return;

  let item;
  try {
    item = JSON.parse(payload.replace(/&quot;/g, '"'));
  } catch (error) {
    return;
  }

  tooltip.innerHTML = getBarTooltipContent(item);
  tooltip.classList.remove('bar-chart-tooltip-hidden');
  moveBarTooltip(event, element);
}

function moveBarTooltip(event, element) {
  const stage = getBarStage(element);
  if (!stage) return;
  const tooltip = stage.querySelector('.bar-chart-tooltip');
  if (!tooltip || tooltip.classList.contains('bar-chart-tooltip-hidden')) return;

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

function hideBarTooltip(element) {
  const stage = getBarStage(element);
  if (!stage) return;
  const tooltip = stage.querySelector('.bar-chart-tooltip');
  if (!tooltip) return;
  tooltip.classList.add('bar-chart-tooltip-hidden');
  tooltip.innerHTML = '';
}

function getBarDisplayValue(item, displayMode, valueType, totals) {
  var totalItems = item.count || 0;
  var totalCheckouts = item.totalCharges || 0;
  var totalPrice = item.totalPrice || 0;
  var averagePrice = item.averagePrice || 0;
  var onLoan = item.onLoan || 0;
  var onLoanPct = totalItems > 0 ? (onLoan / totalItems) * 100 : 0;
  var checkoutsPerItem = totalItems > 0 ? totalCheckouts / totalItems : 0;
  var pricePerCheckout = totalCheckouts > 0 ? totalPrice / totalCheckouts : 0;
  if (displayMode === 'items') return totalItems;
  if (displayMode === 'checkouts') return valueType === 'total' ? totalCheckouts : checkoutsPerItem;
  if (displayMode === 'price') return valueType === 'total' ? totalPrice : averagePrice;
  if (displayMode === 'onLoanPercent') return onLoanPct;
  if (displayMode === 'pricePerCheckout') return pricePerCheckout;
  if (displayMode === 'relativeUse') {
    var tia = totals && totals.totalItemsAll || 0;
    var tca = totals && totals.totalCheckoutsAll || 0;
    return (totalItems > 0 && tia > 0 && tca > 0)
      ? (totalCheckouts / tca) / (totalItems / tia)
      : 0;
  }
  return totalCheckouts;
}

function getBarAxisLabelForMode(displayMode, valueType) {
  if (displayMode === 'onLoanPercent') return 'On-Loan %';
  if (displayMode === 'pricePerCheckout') return 'Price/Checkout';
  if (displayMode === 'relativeUse') return 'Relative Use (ratio)';
  var labels = { items: 'Items', checkouts: 'Checkouts', price: 'Price' };
  var prefix = valueType === 'total' ? 'Total' : 'Average';
  return prefix + ' ' + (labels[displayMode] || 'Value');
}

function formatBarCheckoutsValue(value, displayMode, valueType) {
  if (displayMode === 'price' || displayMode === 'pricePerCheckout') {
    return '$' + Number(value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  if (displayMode === 'onLoanPercent') return Number(value).toFixed(1) + '%';
  if (displayMode === 'relativeUse') return Number(value).toFixed(2);
  if (displayMode === 'checkouts' && valueType === 'average') return Number(value).toFixed(2);
  return Math.round(Number(value)).toLocaleString();
}

function generateCheckoutsChartSvg(data, displayMode, valueType) {
  displayMode = displayMode || 'checkouts';
  valueType = valueType || 'total';
  const fontFamily = '"GothamRounded-Book", "Roboto", -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif';
  const chartWidth = 760;

  if (!data || !data.length) {
    return '<div class="bar-chart-stage"><svg width="100%" height="260" viewBox="0 0 760 260" preserveAspectRatio="xMidYMid meet"><text x="380" y="130" text-anchor="middle" fill="var(--text-primary)" font-size="16" font-family="' + fontFamily + '">No checkout data</text></svg><div class="bar-chart-tooltip bar-chart-tooltip-hidden" aria-hidden="true"></div></div>';
  }

  // Pre-compute cross-item totals for relative use calculation
  var totalItemsAll = data.reduce(function(sum, item) { return sum + (item.count || 0); }, 0);
  var totalCheckoutsAll = data.reduce(function(sum, item) { return sum + (item.totalCharges || 0); }, 0);
  var totals = { totalItemsAll: totalItemsAll, totalCheckoutsAll: totalCheckoutsAll };

  const chartData = data.slice().sort((a, b) => getBarDisplayValue(b, displayMode, valueType, totals) - getBarDisplayValue(a, displayMode, valueType, totals));
  const barHeight = 30;
  const barGap = 20;
  const topPadding = 30;
  const leftPadding = 170;
  const rightPadding = 110;
  const bottomPadding = 44;
  const numBars = chartData.length;
  const chartHeight = topPadding + bottomPadding + numBars * barHeight + (numBars > 0 ? (numBars - 1) * barGap : 0);

  const maxValue = chartData.reduce((max, item) => Math.max(max, getBarDisplayValue(item, displayMode, valueType, totals)), 0);
  const xMax = Math.ceil(maxValue * 1.1) || 1;
  const totalWidth = chartWidth - leftPadding - rightPadding;

  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => ({
    x: leftPadding + t * totalWidth,
    value: maxValue * t,
  }));

  const svgContent = [];
  ticks.forEach((tick) => {
    svgContent.push(
      '<line x1="' + tick.x + '" y1="' + (topPadding - 6) + '" x2="' + tick.x + '" y2="' + (chartHeight - bottomPadding) + '" stroke="var(--border-color)" stroke-width="1" stroke-dasharray="4,4" opacity="0.55" />',
      '<text x="' + tick.x + '" y="' + (chartHeight - bottomPadding + 18) + '" text-anchor="middle" fill="var(--text-secondary)" font-size="11" font-family="' + fontFamily + '">' + formatBarCheckoutsValue(tick.value, displayMode, valueType) + '</text>'
    );
  });

  // Axis label
  svgContent.push(
    '<text x="' + (leftPadding + totalWidth / 2) + '" y="' + (chartHeight - bottomPadding + 36) + '" text-anchor="middle" fill="var(--text-secondary)" font-size="11" font-family="' + fontFamily + '">' + getBarAxisLabelForMode(displayMode, valueType) + '</text>'
  );

  chartData.forEach((item, idx) => {
    const y = topPadding + idx * (barHeight + barGap);
    const displayValue = getBarDisplayValue(item, displayMode, valueType, totals);
    const width = Math.max((displayValue / xMax) * totalWidth, 2);
    const barX = leftPadding;
    const labelY = y + barHeight / 2 + 4;
    const formattedValue = formatBarCheckoutsValue(displayValue, displayMode, valueType);
    const cpi = (displayMode === 'checkouts' && valueType === 'total' && typeof item.count === 'number' && item.count > 0)
      ? (item.totalCharges || 0) / item.count
      : 0;

    const payload = escapeBarPayload({
      category: item.category,
      value: item.totalCharges,
      color: item.color,
      originalData: item,
    });

    svgContent.push(
      '<text x="' + (leftPadding - 10) + '" y="' + labelY + '" text-anchor="end" fill="var(--text-primary)" font-size="12" font-family="' + fontFamily + '">' + truncateBarLabel(String(item.category || ''), 24) + '</text>',
      '<rect x="' + barX + '" y="' + y + '" width="' + width + '" height="' + barHeight + '" rx="4" ry="4" fill="' + (item.color || '#4285F4') + '" data-bar-tooltip="' + payload + '" onmouseenter="showBarTooltip(event,this)" onmousemove="moveBarTooltip(event,this)" onmouseleave="hideBarTooltip(this)"></rect>',
      '<text x="' + Math.min(barX + width + 8, chartWidth - rightPadding + 28) + '" y="' + labelY + '" text-anchor="start" fill="var(--text-primary)" font-size="12" font-family="' + fontFamily + '">' + formattedValue + '</text>',
      cpi > 0
        ? ('<text x="' + Math.min(barX + width + 8, chartWidth - rightPadding + 28) + '" y="' + (labelY + 11) + '" text-anchor="start" fill="var(--text-secondary)" font-size="10" font-family="' + fontFamily + '">' + cpi.toFixed(2) + ' c/i</text>')
        : ''
    );
  });

  svgContent.push(
    '<line x1="' + leftPadding + '" y1="' + (chartHeight - bottomPadding) + '" x2="' + (chartWidth - rightPadding) + '" y2="' + (chartHeight - bottomPadding) + '" stroke="var(--border-color)" stroke-width="1.5" />'
  );

  return '<div class="bar-chart-stage"><svg width="100%" height="' + chartHeight + '" viewBox="0 0 ' + chartWidth + ' ' + chartHeight + '" preserveAspectRatio="xMidYMid meet">' +
    svgContent.join('') +
    '</svg><div class="bar-chart-tooltip bar-chart-tooltip-hidden" aria-hidden="true"></div></div>';
}
`;
}
