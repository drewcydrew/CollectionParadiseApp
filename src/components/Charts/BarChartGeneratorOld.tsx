/**
 * BarChartGenerator.ts
 * Contains functions for generating bar chart SVGs and related utilities
 */

export interface BarChartDataPoint {
  name: string; // Match PieChartDataPoint
  value: number;
  available?: number;
  onLoan?: number;
  color: string;
}

/**
 * Generates an SVG string for a bar chart based on the provided data
 */
export function generateBarChartSvg(
  barChartData: BarChartDataPoint[],
  showOnLoanItems: boolean = true
): string {
  if (barChartData.length === 0) {
    return `
<svg width="700" height="400" viewBox="0 0 700 400">
  <text x="350" y="200" text-anchor="middle" fill="#F2C164">No data to display</text>
</svg>`;
  }

  const svgWidth = 700;
  const svgHeight = 400;
  const margin = { top: 40, right: 40, bottom: 80, left: 60 }; // Increased bottom margin
  const width = svgWidth - margin.left - margin.right;
  const height = svgHeight - margin.top - margin.bottom;

  const maxValue = Math.max(...barChartData.map((item) => item.value), 10);
  const yMax = Math.ceil(maxValue * 1.1);

  const barWidth = (width / barChartData.length) * 0.6; // Reduced bar width for better spacing
  const barSpacing = width / barChartData.length;

  const yTicks = 5;
  const yTickValues = Array.from({ length: yTicks + 1 }, (_, i) =>
    Math.round((i * yMax) / yTicks)
  );

  let paths: string[] = [];
  let xLabels: string[] = [];
  let yLabels: string[] = [];

  yTickValues.forEach((tick) => {
    const y = height - (tick / yMax) * height + margin.top;
    paths.push(
      `<line x1="${margin.left}" y1="${y}" x2="${
        svgWidth - margin.right
      }" y2="${y}" stroke="#F2C164" stroke-width="1" stroke-dasharray="3,3" />`
    );
    yLabels.push(
      `<text x="${margin.left - 10}" y="${
        y + 3
      }" text-anchor="end" fill="#F2C164" font-size="12">${tick}</text>`
    );
  });

  barChartData.forEach((item, index) => {
    const barHeight = (item.value / yMax) * height;
    const x = margin.left + index * barSpacing + (barSpacing - barWidth) / 2;
    const y = height - barHeight + margin.top;

    const labelX = x + barWidth / 2;
    const labelY = height + margin.top + 25; // Moved further down to prevent overlap
    let truncatedLabel =
      item.name.length > 8 ? `${item.name.substring(0, 6)}...` : item.name;

    // Calculate checkouts per item if data is available
    const totalCharges = (item as any).totalCharges;
    const count = (item as any).count;

    let checkoutsPerItem = "";
    if (
      typeof totalCharges === "number" &&
      totalCharges > 0 &&
      typeof count === "number" &&
      count > 0
    ) {
      const cpi = (totalCharges / count).toFixed(2);
      checkoutsPerItem = ` | ${cpi} c/i`;
    }

    const tooltipText = `${item.name}: ${item.value}${
      showOnLoanItems &&
      item.available !== undefined &&
      item.onLoan !== undefined
        ? ` (${item.available} available, ${item.onLoan} on loan)`
        : ""
    }${checkoutsPerItem}`;

    paths.push(
      `<rect x="${x}" y="${y}" width="${barWidth}" height="${barHeight}" fill="${item.color}" stroke="#fff" stroke-width="1" rx="4" ry="4">
        <title>${tooltipText}</title>
       </rect>`
    );

    // Value label above bar
    paths.push(
      `<text x="${labelX}" y="${
        y - 6
      }" text-anchor="middle" fill="#F2C164" font-size="11">${
        item.value
      }</text>`
    );

    // Category label below axis - rotated for better fit
    xLabels.push(
      `<text x="${labelX}" y="${labelY}" text-anchor="start" fill="#F2C164" font-size="11" transform="rotate(-45 ${labelX} ${labelY})">${truncatedLabel}</text>`
    );
  });

  // Axis lines
  paths.push(
    `<line x1="${margin.left}" y1="${height + margin.top}" x2="${
      svgWidth - margin.right
    }" y2="${height + margin.top}" stroke="#F2C164" stroke-width="2" />`,
    `<line x1="${margin.left}" y1="${margin.top}" x2="${margin.left}" y2="${
      height + margin.top
    }" stroke="#F2C164" stroke-width="2" />`
  );

  const xAxisLabelX = svgWidth / 2;
  const xAxisLabelY = svgHeight - 10;
  const yAxisLabelX = 15;
  const yAxisLabelY = svgHeight / 2;

  const axisLabels = [
    `<text x="${xAxisLabelX}" y="${xAxisLabelY}" text-anchor="middle" fill="#F2C164" font-size="14">Categories</text>`,
    `<text x="${yAxisLabelX}" y="${yAxisLabelY}" text-anchor="middle" fill="#F2C164" font-size="14" transform="rotate(-90 ${yAxisLabelX} ${yAxisLabelY})">Items</text>`,
  ];

  return `
<svg width="${svgWidth}" height="${svgHeight}" viewBox="0 0 ${svgWidth} ${svgHeight}">
  ${paths.join("\n  ")}
  ${xLabels.join("\n  ")}
  ${yLabels.join("\n  ")}
  ${axisLabels.join("\n  ")}
</svg>`;
}

/**
 * Generates client-side JavaScript for rendering bar charts
 */
export function generateBarChartClientScriptOld(): string {
  return `
// Generate bar chart SVG
function generateBarChartSvg(data, showOnLoanItems = true) {
  if (data.length === 0) {
    return \`
      <svg width="700" height="400" viewBox="0 0 700 400">
        <text x="350" y="200" text-anchor="middle" fill="#F2C164">No data to display</text>
      </svg>
    \`;
  }
  const svgWidth = 700;
  const svgHeight = 400;
  const margin = { top: 40, right: 40, bottom: 80, left: 60 };
  const width = svgWidth - margin.left - margin.right;
  const height = svgHeight - margin.top - margin.bottom;

  const maxValue = Math.max(
    ...data.map(item => item.value),
    10
  );
  const yMax = Math.ceil(maxValue * 1.1);

  const barWidth = (width / data.length) * 0.6;
  const barSpacing = width / data.length;

  const yTicks = 5;
  const yTickValues = Array.from({ length: yTicks + 1 }, (_, i) =>
    Math.round((i * yMax) / yTicks)
  );

  let paths = [];
  let xLabels = [];
  let yLabels = [];

  yTickValues.forEach(tick => {
    const y = height - (tick / yMax) * height + margin.top;
    paths.push(\`<line x1="\${margin.left}" y1="\${y}" x2="\${
      svgWidth - margin.right
    }" y2="\${y}" stroke="#F2C164" stroke-width="1" stroke-dasharray="3,3" />\`);
    yLabels.push(
      \`<text x="\${margin.left - 10}" y="\${y + 3}" text-anchor="end" fill="#F2C164" font-size="12">\${tick}</text>\`
    );
  });

  data.forEach((item, index) => {
    const barHeight = (item.value / yMax) * height;
    const x = margin.left + index * barSpacing + (barSpacing - barWidth) / 2;
    const y = height - barHeight + margin.top;

    const labelX = x + barWidth / 2;
    const labelY = height + margin.top + 25;
    let truncatedLabel = item.name.length > 8 ? 
                       \`\${item.name.substring(0, 6)}...\` : 
                       item.name;

    const fillColor = item.color || getDefaultColor(item.name);

    // Calculate checkouts per item if data is available
    const totalCharges = item.totalCharges;
    const count = item.count;

    let checkoutsPerItem = "";
    if (typeof totalCharges === "number" && totalCharges > 0 && typeof count === "number" && count > 0) {
      const cpi = (totalCharges / count).toFixed(2);
      checkoutsPerItem = \` | \${cpi} c/i\`;
    }

    const tooltipText = \`\${item.name}: \${item.value}\${checkoutsPerItem}\`;

    paths.push(
      \`<rect x="\${x}" y="\${y}" width="\${barWidth}" height="\${barHeight}" fill="\${
        fillColor
      }" stroke="#fff" stroke-width="1" rx="4" ry="4">
        <title>\${tooltipText}</title>
       </rect>\`
    );
    
    // Value label above bar
    paths.push(
      \`<text x="\${labelX}" y="\${y - 6}" text-anchor="middle" fill="#F2C164" font-size="11">\${item.value}</text>\`
    );
    
    // Category label below axis
    xLabels.push(
      \`<text x="\${labelX}" y="\${labelY}" text-anchor="start" fill="#F2C164" font-size="11" transform="rotate(-45 \${labelX} \${labelY})">\${truncatedLabel}</text>\`
    );
  });

  // Axis lines
  paths.push(
    \`<line x1="\${margin.left}" y1="\${
      height + margin.top
    }" x2="\${svgWidth - margin.right}" y2="\${
      height + margin.top
    }" stroke="#F2C164" stroke-width="2" />\`,
    \`<line x1="\${margin.left}" y1="\${margin.top}" x2="\${margin.left}" y2="\${
      height + margin.top
    }" stroke="#F2C164" stroke-width="2" />\`
  );

  const xAxisLabelX = svgWidth / 2;
  const xAxisLabelY = svgHeight - 10;
  const yAxisLabelX = 15;
  const yAxisLabelY = svgHeight / 2;

  const axisLabels = [
    \`<text x="\${xAxisLabelX}" y="\${xAxisLabelY}" text-anchor="middle" fill="#F2C164" font-size="14">Categories</text>\`,
    \`<text x="\${yAxisLabelX}" y="\${yAxisLabelY}" text-anchor="middle" fill="#F2C164" font-size="14" transform="rotate(-90 \${yAxisLabelX} \${yAxisLabelY})">Items</text>\`,
  ];

  return \`
<svg width="\${svgWidth}" height="\${svgHeight}" viewBox="0 0 \${svgWidth} \${svgHeight}">
  \${paths.join("\\n  ")}
  \${xLabels.join("\\n  ")}
  \${yLabels.join("\\n  ")}
  \${axisLabels.join("\\n  ")}
</svg>\`;
}

/**
 * Gets a default color based on a category name
 */
function getDefaultColor(name) {
  const colors = ["#4285F4", "#EA4335", "#FBBC05", "#34A853", "#FF6D01", 
                "#46BDC6", "#7B48C8", "#E91E63", "#9C27B0", "#673AB7"];
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash += name.charCodeAt(i);
  }
  return colors[hash % colors.length];
}
`;
}

/**
 * Gets a default color based on a category name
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
