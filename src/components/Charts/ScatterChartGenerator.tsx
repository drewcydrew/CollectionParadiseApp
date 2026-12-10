/**
 * ScatterChartGenerator.tsx
 * Generates SVG and client-side JS for scatter plots for HTML export.
 */

export interface ScatterChartDataPoint {
  name: string; // Category name
  x: number; // Total checkouts
  y: number; // Total items
  color: string; // Dot color
  size?: number; // Dot radius
  onLoanPercent?: number; // On loan percentage
  originalData?: any; // Original data for calculations
}

export function generateScatterChartSvg(
  data: ScatterChartDataPoint[],
  xLabel: string = "Total Checkouts",
  yLabel: string = "Total Items"
): string {
  if (!data.length) {
    return `
<svg width="700" height="400" viewBox="0 0 700 400">
  <text x="350" y="200" text-anchor="middle" fill="var(--text-primary)">No data to display</text>
</svg>`;
  }

  const svgWidth = 700;
  const svgHeight = 400;
  const margin = { top: 40, right: 40, bottom: 80, left: 100 };
  const width = svgWidth - margin.left - margin.right;
  const height = svgHeight - margin.top - margin.bottom;

  // Calculate data ranges - match ScatterChart logic
  const maxX = Math.max(...data.map((d) => d.x)) * 1.1;
  const maxY = Math.max(...data.map((d) => d.y)) * 1.1;

  let elements: string[] = [];

  // Grid and axes - use CSS variables for theming
  const xTicks = Array.from({ length: 5 }, (_, i) =>
    Math.round((i * maxX) / 4)
  );
  const yTicks = Array.from({ length: 5 }, (_, i) =>
    Math.round((i * maxY) / 4)
  );

  // Y-axis gridlines and labels
  yTicks.forEach((tick) => {
    const y = margin.top + height - (tick / maxY) * height;
    elements.push(
      `<line x1="${margin.left}" y1="${y}" x2="${
        svgWidth - margin.right
      }" y2="${y}" stroke="var(--border-color)" stroke-width="0.5" />`,
      `<text x="${margin.left - 10}" y="${
        y + 4
      }" text-anchor="end" fill="var(--text-primary)" font-size="10">${tick}</text>`
    );
  });

  // X-axis gridlines and labels
  xTicks.forEach((tick) => {
    const x = margin.left + (tick / maxX) * width;
    elements.push(
      `<line x1="${x}" y1="${margin.top}" x2="${x}" y2="${
        svgHeight - margin.bottom
      }" stroke="var(--border-color)" stroke-width="0.5" />`,
      `<text x="${x}" y="${
        svgHeight - margin.bottom + 20
      }" text-anchor="middle" fill="var(--text-primary)" font-size="10">${tick}</text>`
    );
  });

  // Main axes
  elements.push(
    `<line x1="${margin.left}" y1="${margin.top}" x2="${margin.left}" y2="${
      svgHeight - margin.bottom
    }" stroke="var(--text-primary)" stroke-width="1" />`,
    `<line x1="${margin.left}" y1="${svgHeight - margin.bottom}" x2="${
      svgWidth - margin.right
    }" y2="${
      svgHeight - margin.bottom
    }" stroke="var(--text-primary)" stroke-width="1" />`
  );

  // Axis labels
  elements.push(
    `<text x="${svgWidth / 2}" y="${
      svgHeight - 10
    }" text-anchor="middle" fill="var(--text-primary)" font-size="12" font-weight="bold">${xLabel}</text>`,
    `<text x="${margin.left - 60}" y="${
      svgHeight / 2
    }" text-anchor="middle" fill="var(--text-primary)" font-size="12" font-weight="bold" transform="rotate(-90 ${
      margin.left - 60
    } ${svgHeight / 2})">${yLabel}</text>`
  );

  // Data points - match ScatterChart bubble sizing
  data.forEach((point) => {
    const x = margin.left + (point.x / maxX) * width;
    const y = margin.top + height - (point.y / maxY) * height;

    // Calculate bubble size based on on-loan percentage (matching ScatterChart)
    const onLoanPercent = point.onLoanPercent || 0;
    const baseSize = 8 + (onLoanPercent / 100) * 35; // Match web sizing
    const r = point.size || baseSize;

    // Enhanced tooltip content
    let tooltipContent = `${point.name}`;
    tooltipContent += ` | ${xLabel}: ${point.x}`;
    tooltipContent += ` | ${yLabel}: ${point.y}`;

    if (point.onLoanPercent !== undefined) {
      tooltipContent += ` | On Loan: ${point.onLoanPercent.toFixed(1)}%`;
    }

    // Add data point with improved styling
    elements.push(
      `<circle cx="${x}" cy="${y}" r="${r}" fill="${point.color}" opacity="0.6" stroke="#fff" stroke-width="1">
        <title>${tooltipContent}</title>
      </circle>`
    );

    // Add category label next to point
    elements.push(
      `<text x="${x + r + 5}" y="${
        y + 4
      }" font-size="10" fill="var(--text-primary)" text-anchor="start">${truncate(
        point.name,
        12
      )}</text>`
    );
  });

  return `<svg width="${svgWidth}" height="${svgHeight}" viewBox="0 0 ${svgWidth} ${svgHeight}">
  ${elements.join("\n  ")}
</svg>`;
}

function truncate(text: string, max: number) {
  return text.length > max ? text.slice(0, max - 2) + "…" : text;
}

export function generateScatterChartClientScript(): string {
  return `
function generateScatterChartSvg(data, xLabel = "Total Checkouts", yLabel = "Total Items") {
  if (!data.length) {
    return \`<svg width="700" height="400" viewBox="0 0 700 400">
      <text x="350" y="200" text-anchor="middle" fill="var(--text-primary)">No data to display</text>
    </svg>\`;
  }

  const svgWidth = 700;
  const svgHeight = 400;
  const margin = { top: 40, right: 40, bottom: 80, left: 100 };
  const width = svgWidth - margin.left - margin.right;
  const height = svgHeight - margin.top - margin.bottom;

  const maxX = Math.max(...data.map(d => d.x)) * 1.1;
  const maxY = Math.max(...data.map(d => d.y)) * 1.1;

  let elements = [];

  // Create ticks arrays
  const xTicks = Array.from({length: 5}, (_, i) => Math.round((i * maxX) / 4));
  const yTicks = Array.from({length: 5}, (_, i) => Math.round((i * maxY) / 4));

  // Y-axis gridlines and labels
  yTicks.forEach(tick => {
    const y = margin.top + height - (tick / maxY) * height;
    elements.push(
      \`<line x1="\${margin.left}" y1="\${y}" x2="\${svgWidth - margin.right}" y2="\${y}" stroke="var(--border-color)" stroke-width="0.5" />\`,
      \`<text x="\${margin.left - 10}" y="\${y + 4}" text-anchor="end" fill="var(--text-primary)" font-size="10">\${tick}</text>\`
    );
  });

  // X-axis gridlines and labels  
  xTicks.forEach(tick => {
    const x = margin.left + (tick / maxX) * width;
    elements.push(
      \`<line x1="\${x}" y1="\${margin.top}" x2="\${x}" y2="\${svgHeight - margin.bottom}" stroke="var(--border-color)" stroke-width="0.5" />\`,
      \`<text x="\${x}" y="\${svgHeight - margin.bottom + 20}" text-anchor="middle" fill="var(--text-primary)" font-size="10">\${tick}</text>\`
    );
  });

  // Main axes
  elements.push(
    \`<line x1="\${margin.left}" y1="\${margin.top}" x2="\${margin.left}" y2="\${svgHeight - margin.bottom}" stroke="var(--text-primary)" stroke-width="1" />\`,
    \`<line x1="\${margin.left}" y1="\${svgHeight - margin.bottom}" x2="\${svgWidth - margin.right}" y2="\${svgHeight - margin.bottom}" stroke="var(--text-primary)" stroke-width="1" />\`
  );

  // Axis labels
  elements.push(
    \`<text x="\${svgWidth / 2}" y="\${svgHeight - 10}" text-anchor="middle" fill="var(--text-primary)" font-size="12" font-weight="bold">\${xLabel}</text>\`,
    \`<text x="\${margin.left - 60}" y="\${svgHeight / 2}" text-anchor="middle" fill="var(--text-primary)" font-size="12" font-weight="bold" transform="rotate(-90 \${margin.left - 60} \${svgHeight / 2})">\${yLabel}</text>\`
  );

  // Data points
  data.forEach(point => {
    const x = margin.left + (point.x / maxX) * width;
    const y = margin.top + height - (point.y / maxY) * height;
    
    const onLoanPercent = point.onLoanPercent || 0;
    const baseSize = 8 + (onLoanPercent / 100) * 35;
    const r = point.size || baseSize;

    let tooltipContent = point.name;
    tooltipContent += " | " + xLabel + ": " + point.x;
    tooltipContent += " | " + yLabel + ": " + point.y;
    
    if (point.onLoanPercent !== undefined) {
      tooltipContent += " | On Loan: " + point.onLoanPercent.toFixed(1) + "%";
    }

    elements.push(
      \`<circle cx="\${x}" cy="\${y}" r="\${r}" fill="\${point.color}" opacity="0.6" stroke="#fff" stroke-width="1">
        <title>\${tooltipContent}</title>
      </circle>\`,
      \`<text x="\${x + r + 5}" y="\${y + 4}" font-size="10" fill="var(--text-primary)" text-anchor="start">\${truncate(point.name, 12)}</text>\`
    );
  });

  return \`<svg width="\${svgWidth}" height="\${svgHeight}" viewBox="0 0 \${svgWidth} \${svgHeight}">
    \${elements.join("\\n  ")}
  </svg>\`;

  function truncate(text, max) {
    return text.length > max ? text.slice(0, max - 2) + "…" : text;
  }
}
`;
}
