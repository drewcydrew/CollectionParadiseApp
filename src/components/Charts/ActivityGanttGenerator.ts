/**
 * ActivityGanttGenerator.ts
 * Generates an SVG string + client JS for a Gantt-style activity chart export.
 */

export interface ActivityGanttDataPoint {
  name: string;
  earliestDate: Date | string;
  latestDate: Date | string;
  color: string;
  count?: number;
  totalCharges?: number;
  totalPrice?: number;
  averagePrice?: number;
}

function formatDate(date: Date) {
  return `${date.getMonth() + 1}/${date.getDate()}/${date.getFullYear()}`;
}

function escapePayload(obj: any): string {
  return JSON.stringify(obj).replace(/"/g, "&quot;");
}

function buildActivityStage(content: string): string {
  return `
<div class="activity-chart-stage">
  ${content}
  <div class="activity-chart-tooltip activity-chart-tooltip-hidden" aria-hidden="true"></div>
</div>`;
}

function getActivityBaseValue(item: ActivityGanttDataPoint): number {
  if (typeof item.totalCharges === "number" && item.totalCharges > 0) {
    return item.totalCharges;
  }
  if (typeof item.count === "number" && item.count > 0) {
    return item.count;
  }
  return 0;
}

function formatActivityBarText(
  value: number,
  durationYears: number,
  scaleBarHeight: boolean,
): string {
  if (!scaleBarHeight || durationYears <= 0) {
    return Math.round(value).toLocaleString();
  }

  const perYear = value / durationYears;
  return `${Math.round(value).toLocaleString()} (${Math.round(perYear).toLocaleString()}/yr)`;
}

/**
 * Generates an SVG string for a Gantt chart based on the provided data.
 */
export function generateActivityGanttSvg(
  data: ActivityGanttDataPoint[],
  scaleBarHeight = false,
): string {
  const fontFamily =
    '"GothamRounded-Book", "Roboto", -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif';

  if (!data.length) {
    return buildActivityStage(`
<svg width="100%" height="240" viewBox="0 0 900 240" preserveAspectRatio="xMidYMid meet">
  <text x="450" y="120" text-anchor="middle" fill="var(--text-primary)" font-size="16" font-family="${fontFamily}">No activity data</text>
</svg>`);
  }

  const items = data
    .map((item) => ({
      ...item,
      earliestDate: new Date(item.earliestDate),
      latestDate: new Date(item.latestDate),
      displayTitle: item.name,
    }))
    .filter(
      (item) =>
        !isNaN(item.earliestDate.getTime()) &&
        !isNaN(item.latestDate.getTime()) &&
        item.earliestDate <= item.latestDate,
    )
    .sort((a, b) => a.earliestDate.getTime() - b.earliestDate.getTime());

  if (!items.length) {
    return buildActivityStage(`
<svg width="100%" height="240" viewBox="0 0 900 240" preserveAspectRatio="xMidYMid meet">
  <text x="450" y="120" text-anchor="middle" fill="var(--text-primary)" font-size="16" font-family="${fontFamily}">No valid activity data</text>
</svg>`);
  }

  const allDates = items.flatMap((item) => [item.earliestDate, item.latestDate]);
  const minDate = new Date(Math.min(...allDates.map((d) => d.getTime())));
  const maxDate = new Date(Math.max(...allDates.map((d) => d.getTime())));

  const chartWidth = 900;
  const leftPadding = 170;
  const rightPadding = 30;
  const topPadding = 52;
  const barGap = 16;
  const minBarHeight = 8;
  const maxBarHeight = 96;
  const uniformBarHeight = 18;

  const getBarX = (startDate: Date) => {
    const totalMs = maxDate.getTime() - minDate.getTime() || 1;
    return (
      leftPadding +
      ((startDate.getTime() - minDate.getTime()) / totalMs) *
        (chartWidth - leftPadding - rightPadding)
    );
  };

  const getBarWidth = (startDate: Date, endDate: Date) => {
    const totalMs = maxDate.getTime() - minDate.getTime() || 1;
    return Math.max(
      ((endDate.getTime() - startDate.getTime()) / totalMs) *
        (chartWidth - leftPadding - rightPadding),
      2,
    );
  };

  const getDurationYears = (item: { earliestDate: Date; latestDate: Date }) =>
    (item.latestDate.getTime() - item.earliestDate.getTime()) /
    (1000 * 60 * 60 * 24 * 365.25);

  const maxMetricPerYear = scaleBarHeight
    ? Math.max(
        ...items.map((item) => {
          const durationYears = getDurationYears(item);
          if (durationYears <= 0) return 0;
          return getActivityBaseValue(item) / durationYears;
        }),
      )
    : 0;

  const getBarHeight = (item: { earliestDate: Date; latestDate: Date } & ActivityGanttDataPoint) => {
    if (!scaleBarHeight) {
      return uniformBarHeight;
    }

    const durationYears = getDurationYears(item);
    if (durationYears <= 0) return minBarHeight;

    const metricPerYear = getActivityBaseValue(item) / durationYears;
    if (maxMetricPerYear <= 0) return minBarHeight;

    const ratio = metricPerYear / maxMetricPerYear;
    return Math.max(minBarHeight + ratio * (maxBarHeight - minBarHeight), minBarHeight);
  };

  const barHeights = items.map((item) => getBarHeight(item));
  const totalBarHeight = barHeights.reduce((sum, h) => sum + h, 0);
  const chartHeight = topPadding + 60 + totalBarHeight + Math.max(0, items.length - 1) * barGap + 10;

  const getBarY = (index: number) => {
    let y = topPadding + 10;
    for (let i = 0; i < index; i++) {
      y += barHeights[i] + barGap;
    }
    return y;
  };

  const gridlines: { x: number; year: number }[] = [];
  const startYear = minDate.getFullYear();
  const endYear = maxDate.getFullYear();
  for (let year = startYear; year <= endYear; year++) {
    const date = new Date(year, 0, 1);
    if (date < minDate) continue;
    if (date > maxDate) break;
    gridlines.push({ x: getBarX(date), year });
  }

  const svgContent: string[] = [];

  svgContent.push(
    `<line x1="${leftPadding}" y1="${topPadding}" x2="${chartWidth - rightPadding}" y2="${topPadding}" stroke="var(--border-color)" stroke-width="1" />`,
  );

  gridlines.forEach((line) => {
    svgContent.push(
      `<line x1="${line.x}" y1="${topPadding}" x2="${line.x}" y2="${chartHeight - 26}" stroke="var(--border-color)" stroke-width="1" opacity="0.6" />`,
      `<text x="${line.x}" y="${topPadding - 18}" font-size="10" fill="var(--text-secondary)" text-anchor="middle" transform="rotate(-90 ${line.x} ${topPadding - 18})" font-family="${fontFamily}">${line.year}</text>`,
      `<text x="${line.x}" y="${chartHeight - 10}" font-size="10" fill="var(--text-secondary)" text-anchor="middle" transform="rotate(-90 ${line.x} ${chartHeight - 10})" font-family="${fontFamily}">${line.year}</text>`,
    );
  });

  items.forEach((item, idx) => {
    const x = getBarX(item.earliestDate);
    const width = getBarWidth(item.earliestDate, item.latestDate);
    const y = getBarY(idx);
    const height = barHeights[idx];
    const durationYears = getDurationYears(item);
    const barLabel = formatActivityBarText(
      getActivityBaseValue(item),
      durationYears,
      scaleBarHeight,
    );

    const payload = escapePayload({
      ...item,
      durationYears,
      startLabel: formatDate(item.earliestDate),
      endLabel: formatDate(item.latestDate),
    });

    svgContent.push(
      `<text x="${leftPadding - 10}" y="${y + height / 2 + 4}" font-size="12" fill="var(--text-primary)" text-anchor="end" font-family="${fontFamily}">${item.displayTitle.length > 24 ? `${item.displayTitle.slice(0, 23)}...` : item.displayTitle}</text>`,
      `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${item.color || "#4285F4"}" rx="4" ry="4" data-activity-tooltip="${payload}" onmouseenter="showActivityTooltip(event,this)" onmousemove="moveActivityTooltip(event,this)" onmouseleave="hideActivityTooltip(this)"></rect>`,
      width > 62
        ? `<text x="${x + width / 2}" y="${y + height / 2 + 4}" font-size="10" fill="#fff" text-anchor="middle" font-weight="700" font-family="${fontFamily}">${barLabel}</text>`
        : "",
    );
  });

  return buildActivityStage(`
<svg width="100%" height="${chartHeight}" viewBox="0 0 ${chartWidth} ${chartHeight}" preserveAspectRatio="xMidYMid meet">
  ${svgContent.join("\n  ")}
</svg>`);
}

export function generateActivityGanttClientScript(): string {
  return `
function formatActivityDate(date) {
  return (date.getMonth() + 1) + '/' + date.getDate() + '/' + date.getFullYear();
}

function escapeActivityPayload(obj) {
  return JSON.stringify(obj).replace(/"/g, '&quot;');
}

function getActivityTooltipContent(item) {
  const count = Number(item.count || 0);
  const totalCharges = Number(item.totalCharges || 0);
  const totalPrice = Number(item.totalPrice || 0);
  const durationYears = Number(item.durationYears || 0);
  const perYear = durationYears > 0 ? totalCharges / durationYears : 0;

  return '<div class="activity-tooltip-card">' +
    '<div class="activity-tooltip-title">' + (item.displayTitle || item.name || 'Category') + '</div>' +
    '<div class="activity-tooltip-date">' + (item.startLabel || 'N/A') + ' -> ' + (item.endLabel || 'N/A') + ' (' + durationYears.toFixed(1) + ' years)</div>' +
    '<div class="activity-tooltip-grid">' +
      '<div class="activity-tooltip-row"><span>Items</span><strong>' + (count > 0 ? count.toLocaleString() : 'N/A') + '</strong></div>' +
      '<div class="activity-tooltip-row"><span>Checkouts</span><strong>' + totalCharges.toLocaleString() + '</strong></div>' +
      '<div class="activity-tooltip-row"><span>Checkouts/Year</span><strong>' + (perYear > 0 ? perYear.toFixed(1) : 'N/A') + '</strong></div>' +
      '<div class="activity-tooltip-row"><span>Total Price</span><strong>' + (totalPrice > 0 ? ('$' + totalPrice.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })) : 'N/A') + '</strong></div>' +
    '</div>' +
  '</div>';
}

function getActivityStage(element) {
  return element && element.closest ? element.closest('.activity-chart-stage') : null;
}

function showActivityTooltip(event, element) {
  const stage = getActivityStage(element);
  if (!stage) return;
  const tooltip = stage.querySelector('.activity-chart-tooltip');
  if (!tooltip) return;
  const payload = element.getAttribute('data-activity-tooltip');
  if (!payload) return;

  let item;
  try {
    item = JSON.parse(payload.replace(/&quot;/g, '"'));
  } catch (error) {
    return;
  }

  tooltip.innerHTML = getActivityTooltipContent(item);
  tooltip.classList.remove('activity-chart-tooltip-hidden');
  moveActivityTooltip(event, element);
}

function moveActivityTooltip(event, element) {
  const stage = getActivityStage(element);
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

function hideActivityTooltip(element) {
  const stage = getActivityStage(element);
  if (!stage) return;
  const tooltip = stage.querySelector('.activity-chart-tooltip');
  if (!tooltip) return;
  tooltip.classList.add('activity-chart-tooltip-hidden');
  tooltip.innerHTML = '';
}

function getActivityBaseValue(item, displayMode, valueType) {
  var count = typeof item.count === 'number' ? item.count : 0;
  var totalCharges = typeof item.totalCharges === 'number' ? item.totalCharges : 0;
  var totalPrice = typeof item.totalPrice === 'number' ? item.totalPrice : 0;
  if (displayMode === 'items') return count;
  if (displayMode === 'price') return valueType === 'average' ? (count > 0 ? totalPrice / count : 0) : totalPrice;
  if (displayMode === 'checkouts') return valueType === 'average' ? (count > 0 ? totalCharges / count : 0) : totalCharges;
  // default: checkouts total (original behavior)
  if (totalCharges > 0) return totalCharges;
  if (count > 0) return count;
  return 0;
}

function formatActivityBarText(value, durationYears, scaleBarHeight) {
  if (!scaleBarHeight || durationYears <= 0) {
    return Math.round(value).toLocaleString();
  }

  const perYear = value / durationYears;
  return Math.round(value).toLocaleString() + ' (' + Math.round(perYear).toLocaleString() + '/yr)';
}

function generateActivityGanttSvg(data, scaleBarHeight, displayMode, valueType) {
  if (typeof scaleBarHeight !== 'boolean') {
    scaleBarHeight = false;
  }
  const fontFamily = '"GothamRounded-Book", "Roboto", -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif';
  if (!data.length) {
    return '<div class="activity-chart-stage"><svg width="100%" height="240" viewBox="0 0 900 240" preserveAspectRatio="xMidYMid meet"><text x="450" y="120" text-anchor="middle" fill="var(--text-primary)" font-size="16" font-family="' + fontFamily + '">No activity data</text></svg><div class="activity-chart-tooltip activity-chart-tooltip-hidden" aria-hidden="true"></div></div>';
  }

  const items = data
    .map((item) => ({
      ...item,
      earliestDate: new Date(item.earliestDate),
      latestDate: new Date(item.latestDate),
      displayTitle: item.name,
    }))
    .filter((item) => !isNaN(item.earliestDate.getTime()) && !isNaN(item.latestDate.getTime()) && item.earliestDate <= item.latestDate)
    .sort((a, b) => a.earliestDate.getTime() - b.earliestDate.getTime());

  if (!items.length) {
    return '<div class="activity-chart-stage"><svg width="100%" height="240" viewBox="0 0 900 240" preserveAspectRatio="xMidYMid meet"><text x="450" y="120" text-anchor="middle" fill="var(--text-primary)" font-size="16" font-family="' + fontFamily + '">No valid activity data</text></svg><div class="activity-chart-tooltip activity-chart-tooltip-hidden" aria-hidden="true"></div></div>';
  }

  const allDates = items.flatMap((item) => [item.earliestDate, item.latestDate]);
  const minDate = new Date(Math.min(...allDates.map((d) => d.getTime())));
  const maxDate = new Date(Math.max(...allDates.map((d) => d.getTime())));

  const chartWidth = 900;
  const leftPadding = 170;
  const rightPadding = 30;
  const topPadding = 52;
  const barGap = 16;
  const minBarHeight = 8;
  const maxBarHeight = 96;
  const uniformBarHeight = 18;

  function getBarX(startDate) {
    const totalMs = maxDate.getTime() - minDate.getTime() || 1;
    return leftPadding + ((startDate.getTime() - minDate.getTime()) / totalMs) * (chartWidth - leftPadding - rightPadding);
  }

  function getBarWidth(startDate, endDate) {
    const totalMs = maxDate.getTime() - minDate.getTime() || 1;
    return Math.max(((endDate.getTime() - startDate.getTime()) / totalMs) * (chartWidth - leftPadding - rightPadding), 2);
  }

  function getDurationYears(item) {
    return (item.latestDate.getTime() - item.earliestDate.getTime()) / (1000 * 60 * 60 * 24 * 365.25);
  }

  const maxMetricPerYear = scaleBarHeight
    ? Math.max(...items.map((item) => {
        const durationYears = getDurationYears(item);
        if (durationYears <= 0) return 0;
        return getActivityBaseValue(item, displayMode, valueType) / durationYears;
      }))
    : 0;

  function getBarHeight(item) {
    if (!scaleBarHeight) {
      return uniformBarHeight;
    }

    const durationYears = getDurationYears(item);
    if (durationYears <= 0) return minBarHeight;

    const metricPerYear = getActivityBaseValue(item, displayMode, valueType) / durationYears;
    if (maxMetricPerYear <= 0) return minBarHeight;

    const ratio = metricPerYear / maxMetricPerYear;
    return Math.max(minBarHeight + ratio * (maxBarHeight - minBarHeight), minBarHeight);
  }

  const barHeights = items.map((item) => getBarHeight(item));
  const totalBarHeight = barHeights.reduce((sum, h) => sum + h, 0);
  const chartHeight = topPadding + 60 + totalBarHeight + Math.max(0, items.length - 1) * barGap + 10;

  function getBarY(index) {
    let y = topPadding + 10;
    for (let i = 0; i < index; i++) {
      y += barHeights[i] + barGap;
    }
    return y;
  }

  const gridlines = [];
  const startYear = minDate.getFullYear();
  const endYear = maxDate.getFullYear();
  for (let year = startYear; year <= endYear; year++) {
    const date = new Date(year, 0, 1);
    if (date < minDate) continue;
    if (date > maxDate) break;
    gridlines.push({ x: getBarX(date), year });
  }

  const svgContent = [];
  svgContent.push('<line x1="' + leftPadding + '" y1="' + topPadding + '" x2="' + (chartWidth - rightPadding) + '" y2="' + topPadding + '" stroke="var(--border-color)" stroke-width="1" />');

  gridlines.forEach((line) => {
    svgContent.push(
      '<line x1="' + line.x + '" y1="' + topPadding + '" x2="' + line.x + '" y2="' + (chartHeight - 26) + '" stroke="var(--border-color)" stroke-width="1" opacity="0.6" />',
      '<text x="' + line.x + '" y="' + (topPadding - 18) + '" font-size="10" fill="var(--text-secondary)" text-anchor="middle" transform="rotate(-90 ' + line.x + ' ' + (topPadding - 18) + ')" font-family="' + fontFamily + '">' + line.year + '</text>',
      '<text x="' + line.x + '" y="' + (chartHeight - 10) + '" font-size="10" fill="var(--text-secondary)" text-anchor="middle" transform="rotate(-90 ' + line.x + ' ' + (chartHeight - 10) + ')" font-family="' + fontFamily + '">' + line.year + '</text>'
    );
  });

  items.forEach((item, idx) => {
    const x = getBarX(item.earliestDate);
    const width = getBarWidth(item.earliestDate, item.latestDate);
    const y = getBarY(idx);
    const height = barHeights[idx];
    const durationYears = getDurationYears(item);
    const barLabel = formatActivityBarText(getActivityBaseValue(item, displayMode, valueType), durationYears, scaleBarHeight);

    const payload = escapeActivityPayload({
      ...item,
      durationYears,
      startLabel: formatActivityDate(item.earliestDate),
      endLabel: formatActivityDate(item.latestDate),
    });

    svgContent.push(
      '<text x="' + (leftPadding - 10) + '" y="' + (y + height / 2 + 4) + '" font-size="12" fill="var(--text-primary)" text-anchor="end" font-family="' + fontFamily + '">' + (String(item.displayTitle || '').length > 24 ? String(item.displayTitle || '').slice(0, 23) + '...' : String(item.displayTitle || '')) + '</text>',
      '<rect x="' + x + '" y="' + y + '" width="' + width + '" height="' + height + '" fill="' + (item.color || '#4285F4') + '" rx="4" ry="4" data-activity-tooltip="' + payload + '" onmouseenter="showActivityTooltip(event,this)" onmousemove="moveActivityTooltip(event,this)" onmouseleave="hideActivityTooltip(this)"></rect>',
      width > 62
        ? '<text x="' + (x + width / 2) + '" y="' + (y + height / 2 + 4) + '" font-size="10" fill="#fff" text-anchor="middle" font-weight="700" font-family="' + fontFamily + '">' + barLabel + '</text>'
        : ''
    );
  });

  return '<div class="activity-chart-stage"><svg width="100%" height="' + chartHeight + '" viewBox="0 0 ' + chartWidth + ' ' + chartHeight + '" preserveAspectRatio="xMidYMid meet">' +
    svgContent.join('') +
    '</svg><div class="activity-chart-tooltip activity-chart-tooltip-hidden" aria-hidden="true"></div></div>';
}
`;
}
