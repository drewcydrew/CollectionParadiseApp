import { Platform, Alert } from "react-native";
import * as FileSystem from "expo-file-system/legacy";
import { httpsCallable } from "firebase/functions";
//import { functions } from "../../api/firebase/firebaseConfig";
import { initializeFirebaseWithConfig } from "../../api/firebase/firebaseConfig";
import type { FirebaseConfig } from "../../config/authConfig";

import { Crop } from "../../types/types";
import { Book } from "../../types/types";
import {
  generatePieChartSvg,
  generatePieChartClientScript,
  PieChartDataPoint,
} from "./PieChartGenerator";
import {
  generateBarChartSvg,
  generateBarChartClientScriptOld,
  BarChartDataPoint,
} from "./BarChartGeneratorOld";
import {
  generateStackedChartSvg,
  generateStackedChartClientScript,
  StackedChartDataPoint,
} from "./StackedChartGenerator";
import {
  generateScatterChartSvg,
  generateScatterChartClientScript,
  ScatterChartDataPoint,
} from "./ScatterChartGenerator";
import {
  generateActivityGanttSvg,
  generateActivityGanttClientScript,
  ActivityGanttDataPoint,
} from "./ActivityGanttGenerator";
import {
  generateActivityWithCheckoutsSvg,
  generateActivityWithCheckoutsClientScript,
} from "./ActivityWithCheckoutsGenerator";
import {
  generateMonthlyCheckoutsSvg,
  generateMonthlyCheckoutsClientScript,
} from "./MonthlyCheckoutsGenerator";
import {
  generateCheckoutsChartSvg,
  generateCheckoutsChartClientScript,
} from "./BarChartGenerator";

// Types
interface ChartItem {
  category: string;
  count: number;
  onLoan?: number;
  available?: number;
  notAvailable?: number;
  earliestDate?: Date;
  latestDate?: Date;
  totalCharges?: number;
  totalPrice?: number; // NEW: Added for price metric display
  averagePrice?: number; // NEW: Added for average price calculations
  excludedItems?: number;
  missing?: number; // Added missing property
  percentage: number;
  color: string;
  checkoutsHistoricByMonth?: { month: string; count: number }[];
}

interface ChartSection {
  includedItems: number;
  excludedItems: number;
  onLoanItems: number;
  availableItems: number;
  itemsByCategory: ChartItem[];
  title?: string;
  libraryGroups?: any[];
}

export interface TableExportSnapshot {
  categoryLabel: string;
  columns: {
    key: string;
    label: string;
    kind: "count" | "average" | "ratio" | "money" | "date";
  }[];
  rows: {
    category: string;
    values: Record<string, number>;
  }[];
  totals: Record<string, number>;
}

export interface ChartExportData {
  title: string;
  charts: {
    [key: string]: {
      type: string;
      title: string;
      section: ChartSection;
      chartType:
        | "pie"
        | "bar"
        | "stacked"
        | "scatter"
        | "activity"
        | "checkouts"
        | "activityCheckouts"
        | "monthly"
        | "checkoutOverTime"
        | "table";
      barDisplayMode?: string;
      barValueType?: string;
      pieChartData: Array<PieChartDataPoint>;
      visibleCats: Set<string>;
      filteredBaseData: ChartItem[];
      total: number;
      libraryGroups?: any[];
      tableExport?: TableExportSnapshot;
    };
  };
  showOnLoanItems: boolean; // Legacy field - kept for compatibility
  // NEW: Status filter properties - capture user's selections at export time
  showAvailableItems?: boolean;
  showMissingItems?: boolean;
  showNotAvailableItems?: boolean;
  activeChartType: string;
  crop?: Crop;
  includeIsbn?: boolean;
  includeLibraryFields?: boolean;
  includeOpenLibraryData?: boolean;
}

// Helper function for formatting numbers
function safeFormat(value: number | undefined): string {
  return typeof value === "number" ? value.toLocaleString() : "0";
}

export function generateHtmlContent(
  data: ChartExportData,
  customTitle?: string,
): string {
  const {
    title,
    charts,
    showOnLoanItems,
    showAvailableItems,
    showMissingItems,
    showNotAvailableItems,
    activeChartType,
  } = data;
  const chartTypes = Object.keys(charts);

  // Prepare chart data for JS
  const pieChartDataMap = Object.fromEntries(
    Object.entries(charts).map(([type, chartData]) => [
      type,
      chartData.pieChartData,
    ]),
  );
  const barChartDataMap = Object.fromEntries(
    Object.entries(charts).map(([type, chartData]) => [
      type,
      chartData.filteredBaseData.map((item) => ({
        name: item.category,
        value: item.count,
        available: item.available,
        onLoan: item.onLoan,
        color: item.color,
      })),
    ]),
  );

  const scatterChartDataMap = Object.fromEntries(
    Object.entries(charts).map(([type, chartData]) => [
      type,
      chartData.filteredBaseData
        .filter(
          (item) =>
            typeof item.count === "number" &&
            typeof item.onLoan === "number" &&
            item.count > 0,
        )
        .map((item) => ({
          name: item.category,
          x: item.count,
          y: item.count > 0 ? ((item.onLoan ?? 0) / item.count) * 100 : 0,
          color: item.color,
        })),
    ]),
  );

  const checkoutsChartDataMap = Object.fromEntries(
    Object.entries(charts).map(([type, chartData]) => [
      type,
      chartData.filteredBaseData
        .filter((item) => item.count > 0)
        .map((item) => ({
          category: item.category,
          totalCharges: item.totalCharges ?? 0,
          color: item.color,
          count: item.count,
          totalPrice: item.totalPrice,
          averagePrice: item.averagePrice,
          earliestDate: item.earliestDate,
          latestDate: item.latestDate,
          available: item.available,
          onLoan: item.onLoan,
        })),
    ]),
  );

  const checkoutOverTimeDataMap = Object.fromEntries(
    Object.entries(charts).map(([type, chartData]) => [
      type,
      chartData.filteredBaseData
        .filter(
          (item) =>
            item.checkoutsHistoricByMonth &&
            item.checkoutsHistoricByMonth.length > 0,
        )
        .map((item) => ({
          category: item.category,
          color: item.color,
          count: item.count,
          totalCharges: item.totalCharges,
          checkoutsHistoricByMonth: item.checkoutsHistoricByMonth ?? [],
        }))
        .sort((a, b) => {
          const totalA = a.checkoutsHistoricByMonth.reduce(
            (s, m) => s + m.count,
            0,
          );
          const totalB = b.checkoutsHistoricByMonth.reduce(
            (s, m) => s + m.count,
            0,
          );
          return totalA - totalB;
        }),
    ]),
  );

  const libraryGroupsMap = Object.fromEntries(
    Object.entries(charts).map(([type, chartData]) => [
      type,
      (chartData as any).libraryGroups ||
        (chartData.section as any)?.libraryGroups ||
        [],
    ]),
  );

  const chartTitlesMap = Object.fromEntries(
    Object.entries(charts).map(([type, chartData]) => [
      type,
      chartData.title || "",
    ]),
  );

  // Chart type state map (default to pie)
  const chartTypeMap = Object.fromEntries(
    Object.entries(charts).map(([type, chartData]) => [
      type,
      chartData.chartType === "bar"
        ? "checkouts"
        : chartData.chartType || "pie",
    ]),
  );

  const barDisplayModeMap = Object.fromEntries(
    Object.entries(charts).map(([type, chartData]) => [
      type,
      {
        displayMode: (chartData as any).barDisplayMode || "checkouts",
        valueType: (chartData as any).barValueType || "total",
      },
    ]),
  );

  const stackedChartDataMap = Object.fromEntries(
    Object.entries(charts).map(([type, chartData]) => [
      type,
      chartData.filteredBaseData.map((item) => ({
        name: item.category,
        available: item.available ?? 0,
        onLoan: item.onLoan ?? 0,
        notAvailable: item.notAvailable ?? 0,
        missing: item.missing ?? 0,
        excluded: item.excludedItems ?? 0,
        color: item.color,
        count: item.count,
        totalCharges: item.totalCharges,
        totalPrice: item.totalPrice,
        averagePrice: item.averagePrice,
        originalData: item,
      })),
    ]),
  );

  const activityGanttDataMap = Object.fromEntries(
    Object.entries(charts).map(([type, chartData]) => [
      type,
      chartData.filteredBaseData
        .filter(
          (item) =>
            item.earliestDate &&
            item.latestDate &&
            !isNaN(new Date(item.earliestDate).getTime()) &&
            !isNaN(new Date(item.latestDate).getTime()),
        )
        .map((item) => ({
          name: item.category,
          earliestDate: item.earliestDate,
          latestDate: item.latestDate,
          color: item.color,
          count: item.count,
          totalCharges: item.totalCharges,
          totalPrice: item.totalPrice,
          averagePrice: item.averagePrice,
        })),
    ]),
  );

  const activityWithCheckoutsDataMap = Object.fromEntries(
    Object.entries(charts).map(([type, chartData]) => [
      type,
      chartData.filteredBaseData
        .filter(
          (item) =>
            item.checkoutsHistoricByMonth &&
            item.checkoutsHistoricByMonth.length > 0,
        )
        .map((item) => ({
          name: item.category,
          color: item.color,
          checkoutsHistoricByMonth: item.checkoutsHistoricByMonth ?? [],
        })),
    ]),
  );

  const monthlyCheckoutsDataMap = Object.fromEntries(
    Object.entries(charts).map(([type, chartData]) => [
      type,
      chartData.filteredBaseData
        .filter(
          (item) =>
            item.checkoutsHistoricByMonth &&
            item.checkoutsHistoricByMonth.length > 0,
        )
        .map((item) => ({
          name: item.category,
          color: item.color,
          checkoutsHistoricByMonth: item.checkoutsHistoricByMonth ?? [],
        })),
    ]),
  );

  // Dropdown for switching between chart sections (hidden when only one section exists)
  const isSingleCot = chartTypes.every(
    (t) => charts[t]?.chartType === "checkoutOverTime",
  );
  const dataTypeDropdownHtml = "";

  const activityScaleToggleHtml = `
    <div class="control-group activity-scale-group" id="activity-scale-group">
      <label class="control-checkbox-label" for="activity-scale-toggle">
        <input id="activity-scale-toggle" type="checkbox" onchange="toggleActivityScale(this.checked)" />
        <span>Scale bar height</span>
      </label>
    </div>
  `;

  const activityCheckoutsNormalizeHtml = "";

  const barControlsHtml = `
    <div class="control-group bar-controls-group hidden" id="bar-controls-group">
      <div class="scatter-control-item">
        <label class="control-label" for="bar-display-mode">Mode</label>
        <select id="bar-display-mode" class="control-select" onchange="updateBarDisplayMode(this.value)">
          <option value="checkouts-total">Checkouts (Total)</option>
          <option value="checkouts-avg">Checkouts (Avg/Item)</option>
          <option value="items">Items</option>
          <option value="price-total">Price (Total)</option>
          <option value="price-avg">Price (Avg)</option>
          <option value="onLoanPercent">On-Loan %</option>
          <option value="pricePerCheckout">Price/Checkout</option>
          <option value="relativeUse">Relative Use</option>
        </select>
      </div>
    </div>
  `;

  const scatterControlsHtml = `
    <div class="control-group scatter-controls-group hidden" id="scatter-controls-group">
      <div class="scatter-control-item">
        <label class="control-label" for="scatter-x-mode">X</label>
        <select id="scatter-x-mode" class="control-select scatter-select" onchange="updateScatterControl('xAxisMode', this.value)">
          <option value="onLoanPercent">On-Loan %</option>
          <option value="items">Items</option>
          <option value="checkouts-total">Checkouts (Total)</option>
          <option value="checkouts-avg">Checkouts (Avg)</option>
          <option value="price-total">Price (Total)</option>
          <option value="price-avg">Price (Avg)</option>
          <option value="pricePerCheckout-total">Price/C.O.</option>
        </select>
      </div>
      <div class="scatter-control-item">
        <label class="control-label" for="scatter-y-mode">Y</label>
        <select id="scatter-y-mode" class="control-select scatter-select" onchange="updateScatterControl('yAxisMode', this.value)">
          <option value="onLoanPercent">On-Loan %</option>
          <option value="items">Items</option>
          <option value="checkouts-total">Checkouts (Total)</option>
          <option value="checkouts-avg">Checkouts (Avg)</option>
          <option value="price-total">Price (Total)</option>
          <option value="price-avg">Price (Avg)</option>
          <option value="pricePerCheckout-total">Price/C.O.</option>
        </select>
      </div>
      <div class="scatter-control-item">
        <label class="control-label" for="scatter-size-mode">Size</label>
        <select id="scatter-size-mode" class="control-select scatter-select" onchange="updateScatterControl('sizeMode', this.value)">
          <option value="onLoanPercent">On-Loan %</option>
          <option value="items">Items</option>
          <option value="checkouts-total">Checkouts (Total)</option>
          <option value="checkouts-avg">Checkouts (Avg)</option>
          <option value="price-total">Price (Total)</option>
          <option value="price-avg">Price (Avg)</option>
          <option value="pricePerCheckout-total">Price/C.O.</option>
        </select>
      </div>
    </div>
  `;

  const stackedStatusControlsHtml = `
    <div class="control-group stacked-status-controls-group hidden" id="stacked-status-controls-group">
      <label class="control-checkbox-label" for="stacked-status-available">
        <input id="stacked-status-available" type="checkbox" onchange="updateStackedStatusToggle('showAvailableItems', this.checked)" />
        <span>Available</span>
      </label>
      <label class="control-checkbox-label" for="stacked-status-onloan">
        <input id="stacked-status-onloan" type="checkbox" onchange="updateStackedStatusToggle('showOnLoanItems', this.checked)" />
        <span>On Loan</span>
      </label>
      <label class="control-checkbox-label" for="stacked-status-notavailable">
        <input id="stacked-status-notavailable" type="checkbox" onchange="updateStackedStatusToggle('showNotAvailableItems', this.checked)" />
        <span>Not Available</span>
      </label>
      <label class="control-checkbox-label" for="stacked-status-missing">
        <input id="stacked-status-missing" type="checkbox" onchange="updateStackedStatusToggle('showMissingItems', this.checked)" />
        <span>Missing</span>
      </label>
    </div>
  `;

  // Chart containers with updated chart type toggle styling
  const chartContainersHtml = chartTypes
    .map((type) => {
      const chartData = charts[type];
      const isActive = type === activeChartType;
      const chartTitle = chartData.title;
      const isCheckoutOverTime = chartData.chartType === "checkoutOverTime";

      // Calculate enhanced statistics like ChartDisplay
      const totalItems = chartData.total;
      const availableItems = chartData.section.availableItems;
      const onLoanItems = chartData.section.onLoanItems;

      const missingItems = chartData.filteredBaseData.reduce(
        (sum, item) => sum + (item.missing || 0),
        0,
      );

      return `
      <div id="chart-section-${type}" class="chart-section" style="display: ${
        isActive ? "block" : "none"
      };">
        <div class="chart-header">
          <div class="chart-title">${chartTitle}</div>
        </div>

        <!-- Enhanced Statistics Display with dynamic updates -->
        <div class="stats" id="stats-${type}">
          <div class="stats-main">
            <strong id="total-items-${type}">${safeFormat(
              totalItems,
            )}</strong> items
          </div>
          <div class="stats-breakdown" id="stats-breakdown-${type}">
            <!-- Will be populated by JavaScript -->
          </div>
        </div>

        ${
          isCheckoutOverTime
            ? (() => {
                const titleLower = (chartTitle || "").toLowerCase();
                const isLocationSection =
                  titleLower.includes("location") ||
                  titleLower.includes("transaction");
                const hasLibraryGroups =
                  Array.isArray((chartData as any).libraryGroups) &&
                  (chartData as any).libraryGroups.length > 0;

                if (isLocationSection) {
                  return `
                  <div class="cot-location-toolbar" id="cot-location-toolbar-${type}">
                    ${
                      hasLibraryGroups
                        ? `<label class="cot-toolbar-checkbox-label">
                      <input type="checkbox" id="cot-groupby-${type}" onchange="toggleCotGroupBy('${type}', this.checked)" />
                      <span>Group by library</span>
                    </label>`
                        : ""
                    }
                    <label class="cot-toolbar-checkbox-label">
                      <input type="checkbox" id="cot-relperf-${type}" onchange="toggleCotRelPerf('${type}', this.checked)" />
                      <span>Relative performance</span>
                    </label>
                    <div class="cot-mincopies-group">
                      <span class="cot-mincopies-label">Min copies:</span>
                      <div class="cot-mincopies-pills">
                        <button type="button" class="cot-mincopies-pill cot-mincopies-pill-active" id="cot-mincopies-${type}-1" onclick="setCotMinCopies('${type}', 1)">1</button>
                        <button type="button" class="cot-mincopies-pill" id="cot-mincopies-${type}-2" onclick="setCotMinCopies('${type}', 2)">2</button>
                        <button type="button" class="cot-mincopies-pill" id="cot-mincopies-${type}-3" onclick="setCotMinCopies('${type}', 3)">3</button>
                        <button type="button" class="cot-mincopies-pill" id="cot-mincopies-${type}-5" onclick="setCotMinCopies('${type}', 5)">5</button>
                        <button type="button" class="cot-mincopies-pill" id="cot-mincopies-${type}-10" onclick="setCotMinCopies('${type}', 10)">10</button>
                        <button type="button" class="cot-mincopies-pill" id="cot-mincopies-${type}-50" onclick="setCotMinCopies('${type}', 50)">50</button>
                        <button type="button" class="cot-mincopies-pill" id="cot-mincopies-${type}-100" onclick="setCotMinCopies('${type}', 100)">100+</button>
                      </div>
                    </div>
                  </div>`;
                }

                return `
                <div class="cot-view-toggle">
                  <button class="cot-toggle-btn cot-toggle-active" id="cot-btn-gantt-${type}" onclick="setCheckoutOverTimeView('${type}', 'gantt')">Timeline</button>
                  <button class="cot-toggle-btn" id="cot-btn-area-${type}" onclick="setCheckoutOverTimeView('${type}', 'area')">Area</button>
                </div>`;
              })()
            : ""
        }
        <!-- Chart Container -->
        <div class="chart-container">
          <div class="chart-svg" id="chart-svg-${type}">
            <!-- Chart will be rendered here -->
          </div>
        </div>

        <!-- Streamlined Legend (non-interactive) -->
        <div class="legend-section">
          <div class="legend-header">
            <h3>Categories</h3>
            <button
              type="button"
              class="legend-bulk-toggle"
              id="legend-bulk-toggle-${type}"
              onclick="toggleAllCategories('${type}')"
              aria-label="Select all categories"
            >
              Select All
            </button>
          </div>
          <div class="legend-container" id="legend-container-${type}">
            ${chartData.filteredBaseData
              .filter((item) => item.count > 0)
              .map((item) => {
                const total = chartData.total;
                const percentage = total
                  ? ((item.count / total) * 100).toFixed(1)
                  : "0";
                const isVisible = chartData.visibleCats.has(item.category);

                return `
                <div
                  class="legend-item ${isVisible ? "legend-item-selected" : "legend-item-deselected"}"
                  data-section="${type}"
                  data-category="${item.category.replace(/'/g, "\\'")}"
                  onclick="toggleCategory('${type}', '${item.category.replace(/'/g, "\\'")}')"
                  role="button"
                  tabindex="0"
                >
                  <div class="legend-row">
                    <div class="legend-checkbox" aria-hidden="true"></div>
                    <div class="color-indicator" style="background-color: ${
                      item.color
                    };"></div>
                    <div class="legend-text">
                      ${item.category}: ${safeFormat(
                        item.count,
                      )} (${percentage}%)
                    </div>
                  </div>
                  ${(() => {
                    const detailParts: string[] = [];
                    if ((item.available || 0) > 0) {
                      detailParts.push(
                        `${safeFormat(item.available || 0)} available`,
                      );
                    }
                    if ((item.onLoan || 0) > 0) {
                      detailParts.push(
                        `${safeFormat(item.onLoan || 0)} on loan`,
                      );
                    }
                    if ((item.notAvailable || 0) > 0) {
                      detailParts.push(
                        `${safeFormat(item.notAvailable || 0)} not available`,
                      );
                    }
                    if ((item.missing || 0) > 0) {
                      detailParts.push(
                        `${safeFormat(item.missing || 0)} missing`,
                      );
                    }

                    if (detailParts.length === 0) return "";
                    return `<div class="legend-detail">${detailParts.join(
                      ", ",
                    )}</div>`;
                  })()}
                </div>`;
              })
              .join("")}
          </div>
        </div>
      </div>
    `;
    })
    .join("");

  // Enhanced CSS styles with fixed light theme for exported HTML
  const enhancedStyles = `
    :root {
      --bg-primary: #ffffff;
      --bg-secondary: #f8f9fa;
      --text-primary: #212529;
      --text-secondary: #6c757d;
      --border-color: #dee2e6;
      --accent-color: #0d6efd;
      --success-color: #198754;
      --warning-color: #fd7e14;
      --danger-color: #dc3545;
      --info-color: #0dcaf0;
    }

    body { 
      font-family: "GothamRounded-Book", "Roboto", -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
      margin: 20px; 
      color: var(--text-primary); 
      line-height: 1.5; 
      background-color: var(--bg-primary); 
      transition: background-color 0.3s ease, color 0.3s ease;
    }
    h1 { 
      color: var(--text-primary); 
      text-align: center; 
      margin-bottom: 5px; 
    }
    h2 { 
      color: var(--text-primary); 
      text-align: center; 
      font-size: 18px; 
      margin-top: 0; 
      margin-bottom: 20px; 
      font-weight: normal; 
    }
    .container { 
      max-width: 1000px; 
      margin: 0 auto; 
      background-color: var(--bg-secondary);
      color: var(--text-primary);
      padding: 20px; 
      border-radius: 16px; 
      border: 1px solid var(--border-color);
      box-shadow: 0 20px 48px rgba(0, 0, 0, 0.14);
      transition: background-color 0.3s ease, border-color 0.3s ease;
    }
    
    /* Control Groups and Dropdowns */
    .controls-section {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 24px;
      margin-bottom: 20px;
      padding: 16px;
      background-color: var(--bg-secondary);
      border-radius: 14px;
      border: 1px solid var(--border-color);
    }
    
    .control-group {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    
    .control-label {
      font-size: 14px;
      font-weight: 600;
      color: var(--text-primary);
      white-space: nowrap;
    }
    
    .control-select {
      padding: 8px 12px;
      font-size: 14px;
      color: var(--text-primary);
      background-color: var(--bg-primary);
      border: 1px solid var(--border-color);
      border-radius: 6px;
      cursor: pointer;
      min-width: 200px;
      transition: all 0.2s ease;
    }
    
    .control-select:hover {
      border-color: var(--accent-color);
      background-color: var(--bg-secondary);
    }
    
    .control-select:focus {
      outline: none;
      border-color: var(--accent-color);
      box-shadow: 0 0 0 3px rgba(13, 110, 253, 0.1);
    }

    .control-checkbox-label {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      font-size: 14px;
      color: var(--text-primary);
      font-weight: 600;
      cursor: pointer;
      user-select: none;
    }

    .control-checkbox-label input {
      width: 16px;
      height: 16px;
      accent-color: var(--accent-color);
      cursor: pointer;
      margin: 0;
    }

    .activity-scale-group.hidden {
      display: none;
    }

    .activity-checkouts-normalize-group.hidden {
      display: none;
    }

    .bar-controls-group.hidden {
      display: none;
    }

    .stacked-status-controls-group {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      align-items: center;
    }

    .stacked-status-controls-group.hidden {
      display: none;
    }

    .scatter-controls-group {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      align-items: center;
    }

    .scatter-controls-group.hidden {
      display: none;
    }

    .scatter-control-item {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .scatter-select {
      min-width: 168px;
      max-width: 220px;
    }
    
    /* Chart Section Header */
    .chart-header {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 16px;
      margin-bottom: 20px;
      padding-bottom: 16px;
      border-bottom: 1px solid var(--border-color);
    }
    .chart-title {
      font-size: 19px;
      font-weight: bold;
      text-align: center;
      color: var(--text-primary);
    }
    
    /* Container for chart sections */
    .chart-section {
      margin-bottom: 40px;
    }
    
    /* Chart Container */
    .chart-container { 
      display: flex; 
      flex-direction: column; 
      align-items: center; 
      margin: 20px 0; 
      background-color: var(--bg-secondary);
      padding: 20px;
      border-radius: 16px;
      border: 1px solid var(--border-color);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.04);
    }
    .pie-chart-stage {
      position: relative;
      width: 100%;
      max-width: 800px;
      min-height: 500px;
    }
    .pie-chart-stage svg {
      max-width: 100%;
      width: 100%;
      height: auto;
      min-height: 500px;
      display: block;
      margin: 0 auto;
    }
    .pie-chart-tooltip {
      position: absolute;
      max-width: 440px;
      min-width: 280px;
      padding: 16px;
      border-radius: 12px;
      background: var(--bg-primary);
      border: 1px solid var(--border-color);
      box-shadow: 0 12px 30px rgba(0, 0, 0, 0.28);
      color: var(--text-primary);
      pointer-events: none;
      z-index: 20;
    }
    .pie-chart-tooltip-hidden {
      display: none;
    }
    .pie-tooltip-card {
      display: flex;
      flex-direction: column;
      gap: 10px;
      font-family: "GothamRounded-Book", "Roboto", -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
    }
    .pie-tooltip-title {
      font-size: 16px;
      font-weight: 700;
      text-align: center;
      color: var(--text-primary);
    }
    .pie-tooltip-primary {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 10px 12px;
      background: var(--bg-secondary);
      border: 1px solid var(--border-color);
      border-radius: 10px;
    }
    .pie-tooltip-swatch {
      width: 14px;
      height: 14px;
      border-radius: 4px;
      border: 1px solid var(--border-color);
      flex-shrink: 0;
    }
    .pie-tooltip-primary-value {
      font-size: 18px;
      font-weight: 700;
      color: var(--text-primary);
    }
    .pie-tooltip-primary-label {
      font-size: 12px;
      color: var(--text-secondary);
      margin-left: auto;
    }
    .pie-tooltip-grid {
      display: grid;
      grid-template-columns: 1fr;
      gap: 6px;
    }
    .pie-tooltip-row {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      padding: 8px 10px;
      background: var(--bg-secondary);
      border: 1px solid var(--border-color);
      border-radius: 8px;
      font-size: 12px;
    }
    .pie-tooltip-row span {
      color: var(--text-secondary);
    }
    .pie-tooltip-row strong {
      color: var(--text-primary);
      font-weight: 700;
    }
    .pie-tooltip-dates {
      padding-top: 8px;
      border-top: 1px solid var(--border-color);
      color: var(--text-secondary);
      font-size: 11px;
      text-align: center;
    }
    .bar-chart-stage {
      position: relative;
      width: 100%;
      max-width: 860px;
      min-height: 260px;
    }
    .bar-chart-stage svg {
      max-width: 100%;
      width: 100%;
      height: auto;
      display: block;
      margin: 0 auto;
    }
    .bar-chart-tooltip {
      position: absolute;
      max-width: 360px;
      min-width: 260px;
      padding: 14px;
      border-radius: 12px;
      background: var(--bg-primary);
      border: 1px solid var(--border-color);
      box-shadow: 0 10px 24px rgba(0, 0, 0, 0.18);
      color: var(--text-primary);
      pointer-events: none;
      z-index: 20;
    }
    .bar-chart-tooltip-hidden {
      display: none;
    }
    .bar-tooltip-card {
      display: flex;
      flex-direction: column;
      gap: 8px;
      font-family: "GothamRounded-Book", "Roboto", -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
    }
    .bar-tooltip-title {
      font-size: 15px;
      font-weight: 700;
      color: var(--text-primary);
      text-align: center;
    }
    .bar-tooltip-primary {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 10px;
      border: 1px solid var(--border-color);
      border-radius: 10px;
      background: var(--bg-secondary);
    }
    .bar-tooltip-swatch {
      width: 12px;
      height: 12px;
      border-radius: 3px;
      border: 1px solid var(--border-color);
      flex-shrink: 0;
    }
    .bar-tooltip-primary-value {
      font-size: 17px;
      font-weight: 700;
      color: var(--text-primary);
    }
    .bar-tooltip-primary-label {
      margin-left: auto;
      font-size: 11px;
      color: var(--text-secondary);
    }
    .bar-tooltip-grid {
      display: grid;
      grid-template-columns: 1fr;
      gap: 6px;
    }
    .bar-tooltip-row {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      font-size: 12px;
      padding: 7px 9px;
      border: 1px solid var(--border-color);
      border-radius: 8px;
      background: var(--bg-secondary);
    }
    .bar-tooltip-row span {
      color: var(--text-secondary);
    }
    .bar-tooltip-row strong {
      color: var(--text-primary);
      font-weight: 700;
    }
    .stacked-chart-stage {
      position: relative;
      width: 100%;
      max-width: 860px;
      min-height: 260px;
    }
    .stacked-chart-stage svg {
      max-width: 100%;
      width: 100%;
      height: auto;
      display: block;
      margin: 0 auto;
    }
    .stacked-chart-tooltip {
      position: absolute;
      max-width: 360px;
      min-width: 260px;
      padding: 14px;
      border-radius: 12px;
      background: var(--bg-primary);
      border: 1px solid var(--border-color);
      box-shadow: 0 10px 24px rgba(0, 0, 0, 0.18);
      color: var(--text-primary);
      pointer-events: none;
      z-index: 20;
    }
    .stacked-chart-tooltip-hidden {
      display: none;
    }
    .stacked-tooltip-card {
      display: flex;
      flex-direction: column;
      gap: 8px;
      font-family: "GothamRounded-Book", "Roboto", -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
    }
    .stacked-tooltip-title {
      font-size: 15px;
      font-weight: 700;
      color: var(--text-primary);
      text-align: center;
    }
    .stacked-tooltip-primary {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 10px;
      border: 1px solid var(--border-color);
      border-radius: 10px;
      background: var(--bg-secondary);
    }
    .stacked-tooltip-primary-value {
      font-size: 17px;
      font-weight: 700;
      color: var(--text-primary);
    }
    .stacked-tooltip-primary-label {
      margin-left: auto;
      font-size: 11px;
      color: var(--text-secondary);
    }
    .stacked-tooltip-grid {
      display: grid;
      grid-template-columns: 1fr;
      gap: 6px;
    }
    .stacked-tooltip-row {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      font-size: 12px;
      padding: 7px 9px;
      border: 1px solid var(--border-color);
      border-radius: 8px;
      background: var(--bg-secondary);
    }
    .stacked-tooltip-row span {
      color: var(--text-secondary);
    }
    .stacked-tooltip-row strong {
      color: var(--text-primary);
      font-weight: 700;
    }
    .activity-chart-stage {
      position: relative;
      width: 100%;
      max-width: 920px;
      min-height: 260px;
    }
    .activity-chart-stage svg {
      max-width: 100%;
      width: 100%;
      height: auto;
      display: block;
      margin: 0 auto;
    }
    .activity-chart-tooltip {
      position: absolute;
      max-width: 420px;
      min-width: 300px;
      padding: 14px;
      border-radius: 12px;
      background: var(--bg-primary);
      border: 1px solid var(--border-color);
      box-shadow: 0 10px 24px rgba(0, 0, 0, 0.18);
      color: var(--text-primary);
      pointer-events: none;
      z-index: 20;
    }
    .activity-chart-tooltip-hidden {
      display: none;
    }
    .activity-tooltip-card {
      display: flex;
      flex-direction: column;
      gap: 8px;
      font-family: "GothamRounded-Book", "Roboto", -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
    }
    .activity-tooltip-title {
      font-size: 15px;
      font-weight: 700;
      color: var(--text-primary);
      text-align: center;
    }
    .activity-tooltip-date {
      font-size: 12px;
      color: var(--text-secondary);
      text-align: center;
      padding-bottom: 6px;
      border-bottom: 1px solid var(--border-color);
    }
    .activity-tooltip-grid {
      display: grid;
      grid-template-columns: 1fr;
      gap: 6px;
    }
    .activity-tooltip-row {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      font-size: 12px;
      padding: 7px 9px;
      border: 1px solid var(--border-color);
      border-radius: 8px;
      background: var(--bg-secondary);
    }
    .activity-tooltip-row span {
      color: var(--text-secondary);
    }
    .activity-tooltip-row strong {
      color: var(--text-primary);
      font-weight: 700;
    }
    .chart-svg { 
      width: 100%;
      max-width: 800px;
      min-height: 400px;
      height: auto;
    }
    .chart-svg svg { 
      max-width: 100%;
      width: 100%;
      height: auto;
      min-height: 400px;
      display: block;
      margin: 0 auto;
    }
    
    /* Statistics */
    .stats { 
      text-align: center; 
      margin-bottom: 25px; 
      background-color: var(--bg-primary);
      padding: 16px; 
      border-radius: 8px;
      border: 1px solid var(--border-color);
    }
    .stats-main {
      font-size: 18px;
      margin-bottom: 8px;
      color: var(--text-primary);
    }
    .stats-breakdown {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      align-items: center;
      gap: 8px;
      font-size: 14px;
    }
    .separator {
      color: var(--text-secondary);
      margin: 0 4px;
    }
    
    /* Legend Section */
    .legend-section {
      margin-top: 12px;
    }
    .legend-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 8px;
      padding-bottom: 6px;
      border-bottom: 1px solid var(--border-color);
    }
    .legend-header h3 {
      margin: 0;
      color: var(--text-primary);
      font-size: 15px;
      font-weight: 500;
    }

    .legend-bulk-toggle {
      padding: 5px 10px;
      font-size: 12px;
      font-weight: 600;
      color: var(--text-primary);
      background-color: var(--bg-primary);
      border: 1px solid var(--border-color);
      border-radius: 8px;
      cursor: pointer;
      transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
    }

    .legend-bulk-toggle:hover {
      border-color: var(--accent-color);
      background-color: var(--bg-secondary);
    }

    .legend-bulk-toggle:focus {
      outline: none;
      border-color: var(--accent-color);
      box-shadow: 0 0 0 2px rgba(13, 110, 253, 0.15);
    }
    
    /* Legend Items */
    .legend-container { 
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding: 0 2px;
    }
    
    .legend-item { 
      position: relative;
      padding: 6px 8px 6px 34px;
      background-color: var(--bg-primary);
      border-radius: 8px;
      border: 1px solid var(--border-color);
      cursor: pointer;
      transition: transform 0.15s ease, opacity 0.15s ease, border-color 0.15s ease, background-color 0.15s ease;
    }

    .legend-item:hover {
      border-color: var(--accent-color);
      transform: translateY(-1px);
    }

    .legend-item-selected {
      opacity: 1;
    }

    .legend-item-deselected {
      opacity: 0.45;
    }

    .legend-item::before {
      content: "";
      position: absolute;
      left: 10px;
      top: 50%;
      width: 14px;
      height: 14px;
      transform: translateY(-50%);
      border-radius: 3px;
      border: 1px solid var(--border-color);
      background-color: var(--bg-secondary);
      box-sizing: border-box;
    }

    .legend-item-selected::before {
      background-color: var(--accent-color);
      border-color: var(--accent-color);
    }

    .legend-item-selected::after {
      content: "✓";
      position: absolute;
      left: 13px;
      top: 50%;
      transform: translateY(-58%);
      color: #fff;
      font-size: 10px;
      font-weight: 700;
    }
    
    .legend-row {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    
    .color-indicator {
      width: 14px;
      height: 14px;
      border-radius: 2px;
      border: 1px solid var(--border-color);
      flex-shrink: 0;
    }
    
    .legend-text {
      flex: 1;
      font-size: 13px;
      color: var(--text-primary);
      line-height: 1.25;
    }

    .legend-detail {
      margin-top: 2px;
      margin-left: 24px;
      font-size: 11px;
      line-height: 1.25;
      color: var(--text-secondary);
    }
    
    /* Color indicators */
    .available { color: var(--success-color); }
    .onloan { color: var(--warning-color); }
    .not-available { color: #6b7280; }
    .missing { color: var(--info-color); }
    
    /* Responsive design */
    @media (max-width: 768px) {
      .stats-breakdown {
        flex-direction: column;
        gap: 4px;
      }
      .legend-container {
        grid-template-columns: 1fr;
      }
      .legend-header {
        flex-wrap: wrap;
        gap: 8px;
      }
      .controls-section {
        padding: 12px;
      }
      .control-group {
        flex-direction: column;
        align-items: flex-start;
      }
      .control-select {
        width: 100%;
      }
    }
    
    .color-box { 
      width: 16px; 
      height: 16px; 
      border-radius: 3px; 
      border: 1px solid var(--border-color);
    }
    
    /* CheckoutOverTime view toggle */
    .cot-view-toggle {
      display: flex;
      justify-content: center;
      margin-bottom: 12px;
    }
    .cot-toggle-btn {
      padding: 7px 18px;
      font-size: 13px;
      font-weight: 600;
      color: var(--text-secondary);
      background-color: var(--bg-primary);
      border: 1px solid var(--border-color);
      cursor: pointer;
      transition: background-color 0.15s ease, color 0.15s ease;
      font-family: inherit;
    }
    .cot-toggle-btn:first-child {
      border-radius: 8px 0 0 8px;
    }
    .cot-toggle-btn:last-child {
      border-radius: 0 8px 8px 0;
      border-left: none;
    }
    .cot-toggle-active {
      background-color: var(--accent-color);
      color: #ffffff;
      border-color: var(--accent-color);
    }

    .cot-location-toolbar {
      display: flex;
      align-items: center;
      justify-content: center;
      flex-wrap: wrap;
      gap: 16px;
      padding: 6px 12px;
      margin-bottom: 12px;
      background: var(--bg-primary);
      border: 1px solid var(--border-color);
      border-radius: 8px;
    }
    .cot-toolbar-checkbox-label {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 12px;
      font-weight: 500;
      color: var(--text-primary);
      cursor: pointer;
    }
    .cot-toolbar-checkbox-label input[type="checkbox"] {
      cursor: pointer;
    }
    .cot-mincopies-group {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .cot-mincopies-label {
      font-size: 12px;
      font-weight: 500;
      color: var(--text-primary);
    }
    .cot-mincopies-pills {
      display: flex;
      align-items: center;
      gap: 4px;
    }
    .cot-mincopies-pill {
      padding: 3px 8px;
      border-radius: 12px;
      border: 1px solid var(--border-color);
      background-color: var(--bg-primary);
      color: var(--text-primary);
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
      transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease;
    }
    .cot-mincopies-pill-active {
      background-color: var(--accent-color);
      border-color: var(--accent-color);
      color: #ffffff;
    }

    .cot-group-card {
      background: var(--bg-primary);
      border: 1px solid var(--border-color);
      border-radius: 8px;
      overflow: hidden;
      margin-bottom: 16px;
    }
    .cot-group-header {
      background: var(--bg-secondary);
      padding: 8px 12px;
      border-bottom: 1px solid var(--border-color);
    }
    .cot-group-title {
      font-size: 13px;
      font-weight: 700;
      color: var(--text-primary);
    }
    .cot-group-subtitle {
      font-size: 11px;
      color: var(--text-secondary);
      margin-top: 2px;
    }

    /* CheckoutOverTime area-mode series tooltip */
    .cot-area-tooltip {
      position: absolute;
      pointer-events: none;
      z-index: 10;
      background: var(--bg-primary);
      border: 1px solid var(--border-color);
      border-radius: 10px;
      padding: 12px 14px 8px 14px;
      min-width: 220px;
      max-width: 300px;
      box-shadow: 0 2px 12px rgba(0,0,0,0.18);
      font-family: inherit;
      display: none;
    }
    .cot-area-tooltip svg {
      width: 100%;
      height: 32px;
      margin: 4px 0 0 0;
      display: block;
    }
    .cot-area-tooltip-visible {
      display: block;
    }
    .cot-area-tooltip-header {
      display: flex;
      align-items: center;
      margin-bottom: 5px;
    }
    .cot-area-tooltip-swatch {
      width: 10px;
      height: 10px;
      border-radius: 2px;
      margin-right: 6px;
      flex-shrink: 0;
    }
    .cot-area-tooltip-name {
      font-size: 13px;
      font-weight: 700;
      color: var(--text-primary);
    }
    .cot-area-tooltip-divider {
      height: 1px;
      background: var(--border-color);
      margin: 0 0 6px 0;
    }
    .cot-area-tooltip-label {
      font-size: 10px;
      color: var(--text-secondary);
      margin-bottom: 2px;
    }
    .cot-area-tooltip-value {
      font-size: 12px;
      font-weight: 600;
      color: var(--text-primary);
      margin-bottom: 3px;
    }

    .footer { 
      text-align: center; 
      margin-top: 30px; 
      font-size: 12px; 
      color: var(--text-secondary); 
    }
  `;

  // Enhanced JavaScript with updated setChartType function
  const enhancedScript = `
    // Chart data for JS
    const pieChartDataMap = ${JSON.stringify(pieChartDataMap)};
    const barChartDataMap = ${JSON.stringify(barChartDataMap)};
    const stackedChartDataMap = ${JSON.stringify(stackedChartDataMap)};
    const scatterChartDataMap = ${JSON.stringify(scatterChartDataMap)};
    const activityGanttDataMap = ${JSON.stringify(activityGanttDataMap)};
    const activityWithCheckoutsDataMap = ${JSON.stringify(activityWithCheckoutsDataMap)};
    const monthlyCheckoutsDataMap = ${JSON.stringify(monthlyCheckoutsDataMap)};
    const checkoutsChartDataMap = ${JSON.stringify(checkoutsChartDataMap)};
    const checkoutOverTimeDataMap = ${JSON.stringify(checkoutOverTimeDataMap)};
    const libraryGroupsMap = ${JSON.stringify(libraryGroupsMap)};
    const chartTitlesMap = ${JSON.stringify(chartTitlesMap)};
    let checkoutOverTimeViewMap = {};
    let cotNormalizeMap = {};
    let cotAnimProgressMap = {};
    let cotRafMap = {};
    let cotHoveredSeriesMap = {};
    let cotGroupByMap = {};
    let cotRelPerfMap = {};
    let cotMinCopiesMap = {};
    let chartTypeMap = ${JSON.stringify(chartTypeMap)};
    const exportActiveChartType = '${activeChartType}';
    let activeChartSection = exportActiveChartType || Object.keys(chartTypeMap)[0];
    const defaultStackedStatus = {
      showAvailableItems: ${showAvailableItems !== false},
      showOnLoanItems: ${showOnLoanItems !== false},
      showNotAvailableItems: ${showNotAvailableItems !== false},
      showMissingItems: ${showMissingItems !== false}
    };
    const stackedStatusMap = Object.fromEntries(
      Object.keys(chartTypeMap).map((key) => [key, { ...defaultStackedStatus }])
    );
    const activityScaleMap = Object.fromEntries(Object.keys(chartTypeMap).map((key) => [key, false]));
    const activityWithCheckoutsNormalizeMap = Object.fromEntries(Object.keys(chartTypeMap).map((key) => [key, false]));
    const barDisplayModeMap = ${JSON.stringify(barDisplayModeMap)};
    const scatterControlMap = Object.fromEntries(Object.keys(chartTypeMap).map((key) => [key, {
      xAxisMode: 'checkouts-total',
      yAxisMode: 'items',
      sizeMode: 'onLoanPercent'
    }]));
    const legendCategoriesMap = ${JSON.stringify(
      Object.fromEntries(
        Object.entries(charts).map(([type, chartData]) => [
          type,
          chartData.filteredBaseData
            .filter((item) => item.count > 0)
            .map((item) => item.category),
        ]),
      ),
    )};
    
    // Store visibility settings
    const visibilitySets = {};
    
    ${chartTypes
      .map(
        (type) => `
    visibilitySets['${type}'] = new Set([${Array.from(charts[type].visibleCats)
      .map((cat) => `'${cat.replace(/'/g, "\\'")}'`)
      .join(",")}]);
    `,
      )
      .join("\n")}

    // Simplified: Data is already filtered by status at export time
    // This function now just returns the original data
    function createFilteredChartData(originalData, chartType, chartDataType) {
      // Since data is pre-filtered, just return it as-is
      return originalData;
    }

    function syncLegendState(section) {
      const items = document.querySelectorAll('.legend-item[data-section="' + section + '"]');
      items.forEach((item) => {
        const category = item.getAttribute('data-category');
        const isSelected = !!category && visibilitySets[section] && visibilitySets[section].has(category);
        item.classList.toggle('legend-item-selected', isSelected);
        item.classList.toggle('legend-item-deselected', !isSelected);
      });

      syncLegendBulkActionState(section);
    }

    function areAllCategoriesSelected(section) {
      const allCategories = legendCategoriesMap[section] || [];
      if (!allCategories.length || !visibilitySets[section]) return false;
      return allCategories.every((category) => visibilitySets[section].has(category));
    }

    function syncLegendBulkActionState(section) {
      const toggleButton = document.getElementById('legend-bulk-toggle-' + section);
      if (!toggleButton) return;

      const allCategories = legendCategoriesMap[section] || [];
      if (!allCategories.length) {
        toggleButton.disabled = true;
        toggleButton.textContent = 'Select All';
        toggleButton.setAttribute('aria-label', 'Select all categories');
        return;
      }

      toggleButton.disabled = false;
      const allSelected = areAllCategoriesSelected(section);
      toggleButton.textContent = allSelected ? 'Deselect All' : 'Select All';
      toggleButton.setAttribute(
        'aria-label',
        allSelected ? 'Deselect all categories' : 'Select all categories'
      );
    }

    function setAllCategories(section, selected) {
      if (!visibilitySets[section]) return;
      const allCategories = legendCategoriesMap[section] || [];

      if (selected) {
        allCategories.forEach((category) => visibilitySets[section].add(category));
      } else {
        allCategories.forEach((category) => visibilitySets[section].delete(category));
      }
    }

    function toggleAllCategories(section) {
      if (!visibilitySets[section]) return;
      const shouldSelectAll = !areAllCategoriesSelected(section);
      setAllCategories(section, shouldSelectAll);
      syncLegendState(section);
      renderChart(section);
    }

    function toggleCategory(section, category) {
      if (!visibilitySets[section]) return;

      if (visibilitySets[section].has(category)) {
        visibilitySets[section].delete(category);
      } else {
        visibilitySets[section].add(category);
      }

      syncLegendState(section);
      renderChart(section);
    }

    function getStackedStatusState(section) {
      if (!stackedStatusMap[section]) {
        stackedStatusMap[section] = { ...defaultStackedStatus };
      }
      return stackedStatusMap[section];
    }

    function applyStackedStatusToItem(item, section) {
      const state = getStackedStatusState(section);
      return {
        ...item,
        available: state.showAvailableItems ? Number(item.available || 0) : 0,
        onLoan: state.showOnLoanItems ? Number(item.onLoan || 0) : 0,
        notAvailable: state.showNotAvailableItems ? Number(item.notAvailable || 0) : 0,
        missing: state.showMissingItems ? Number(item.missing || 0) : 0,
      };
    }

    function getItemStatusTotal(item) {
      return Number(item.available || 0) +
        Number(item.onLoan || 0) +
        Number(item.notAvailable || 0) +
        Number(item.missing || 0);
    }

    function syncStackedStatusControls(section) {
      const group = document.getElementById('stacked-status-controls-group');
      const availableToggle = document.getElementById('stacked-status-available');
      const onLoanToggle = document.getElementById('stacked-status-onloan');
      const notAvailableToggle = document.getElementById('stacked-status-notavailable');
      const missingToggle = document.getElementById('stacked-status-missing');
      if (!group || !availableToggle || !onLoanToggle || !notAvailableToggle || !missingToggle) return;

      const isStacked = (chartTypeMap[section] || 'pie') === 'stacked';
      group.classList.toggle('hidden', !isStacked);
      if (!isStacked) return;

      const state = getStackedStatusState(section);
      availableToggle.checked = !!state.showAvailableItems;
      onLoanToggle.checked = !!state.showOnLoanItems;
      notAvailableToggle.checked = !!state.showNotAvailableItems;
      missingToggle.checked = !!state.showMissingItems;
    }

    function updateStackedStatusToggle(statusKey, checked) {
      const section = getActiveChartSection();
      const state = getStackedStatusState(section);
      state[statusKey] = !!checked;
      renderChart(section);
    }

    // Simplified: Update statistics display with pre-filtered data
    function updateStats(chartType) {
      const originalData = stackedChartDataMap[chartType] || barChartDataMap[chartType] || [];
      
      if (!originalData || originalData.length === 0) return;
      
      // Calculate totals from pre-filtered data
      let filteredTotal = 0;
      let filteredAvailable = 0;
      let filteredOnLoan = 0;
      let filteredNotAvailable = 0;
      let filteredMissing = 0;
      const isStacked = (chartTypeMap[chartType] || 'pie') === 'stacked';
      const stackedState = getStackedStatusState(chartType);
      
      originalData.forEach(item => {
        filteredAvailable += isStacked && !stackedState.showAvailableItems ? 0 : (item.available || 0);
        filteredOnLoan += isStacked && !stackedState.showOnLoanItems ? 0 : (item.onLoan || 0);
        filteredNotAvailable += isStacked && !stackedState.showNotAvailableItems ? 0 : (item.notAvailable || 0);
        filteredMissing += isStacked && !stackedState.showMissingItems ? 0 : (item.missing || 0);
      });
      
      filteredTotal = filteredAvailable + filteredOnLoan + filteredNotAvailable + filteredMissing;
      
      // Update total items display
      const totalElement = document.getElementById('total-items-' + chartType);
      if (totalElement) {
        totalElement.textContent = filteredTotal.toLocaleString();
      }
      
      // Update breakdown display with pre-filtered status data
      const breakdownElement = document.getElementById('stats-breakdown-' + chartType);
      if (breakdownElement) {
        let breakdownHtml = '';
        
        if (filteredAvailable > 0) {
          const percentage = filteredTotal > 0 ? ((filteredAvailable / filteredTotal) * 100).toFixed(1) : '0';
          breakdownHtml += '<span class="available"><strong>' + filteredAvailable.toLocaleString() + '</strong> available (' + percentage + '%)</span>';
        }
        
        if (filteredOnLoan > 0) {
          if (breakdownHtml) breakdownHtml += '<span class="separator">•</span>';
          const percentage = filteredTotal > 0 ? ((filteredOnLoan / filteredTotal) * 100).toFixed(1) : '0';
          breakdownHtml += '<span class="onloan"><strong>' + filteredOnLoan.toLocaleString() + '</strong> on loan (' + percentage + '%)</span>';
        }

        if (filteredNotAvailable > 0) {
          if (breakdownHtml) breakdownHtml += '<span class="separator">•</span>';
          const percentage = filteredTotal > 0 ? ((filteredNotAvailable / filteredTotal) * 100).toFixed(1) : '0';
          breakdownHtml += '<span class="not-available"><strong>' + filteredNotAvailable.toLocaleString() + '</strong> not available (' + percentage + '%)</span>';
        }
        
        if (filteredMissing > 0) {
          if (breakdownHtml) breakdownHtml += '<span class="separator">•</span>';
          const percentage = filteredTotal >0 ? ((filteredMissing / filteredTotal) * 100).toFixed(1) : '0';
          breakdownHtml += '<span class="missing"><strong>' + filteredMissing.toLocaleString() + '</strong> missing (' + percentage + '%)</span>';
        }
        
        breakdownElement.innerHTML = breakdownHtml;
      }
    }

    // FIXED: Chart type toggle logic
    function setChartType(section, type) {
      chartTypeMap[section] = type;
      syncActivityScaleControl(section);
      syncActivityCheckoutsControl(section);
      syncBarModeControl(section);
      syncScatterControls(section);
      syncStackedStatusControls(section);
      renderChart(section);
    }

    function getActiveChartSection() {
      return activeChartSection || Object.keys(chartTypeMap)[0];
    }

    function syncActivityScaleControl(section) {
      const group = document.getElementById('activity-scale-group');
      const toggle = document.getElementById('activity-scale-toggle');
      if (!group || !toggle) return;

      const isActivity = (chartTypeMap[section] || 'pie') === 'activity';
      group.classList.toggle('hidden', !isActivity);
      toggle.checked = !!activityScaleMap[section];
    }

    function toggleActivityScale(checked) {
      const section = getActiveChartSection();
      activityScaleMap[section] = !!checked;
      renderChart(section);
    }

    function syncActivityCheckoutsControl(section) {
      const group = document.getElementById('activity-checkouts-normalize-group');
      const toggle = document.getElementById('activity-checkouts-normalize-toggle');
      if (!group || !toggle) return;

      const isActivityCheckouts = (chartTypeMap[section] || 'pie') === 'activityCheckouts';
      group.classList.toggle('hidden', !isActivityCheckouts);
      toggle.checked = !!activityWithCheckoutsNormalizeMap[section];
    }

    function toggleActivityCheckoutsNormalize(checked) {
      const section = getActiveChartSection();
      activityWithCheckoutsNormalizeMap[section] = !!checked;
      renderChart(section);
    }

    function syncBarModeControl(section) {
      const group = document.getElementById('bar-controls-group');
      if (!group) return;
      const chartType = chartTypeMap[section] || 'pie';
      const showMode = ['pie', 'checkouts', 'stacked', 'activity'].includes(chartType);
      group.classList.toggle('hidden', !showMode);
      if (!showMode) return;
      const isIncompatibleChart = chartType === 'stacked' || chartType === 'activity';
      const select = document.getElementById('bar-display-mode');
      if (select) {
        Array.from(select.options).forEach(function(opt) {
          opt.disabled = isIncompatibleChart && (opt.value === 'onLoanPercent' || opt.value === 'pricePerCheckout' || opt.value === 'relativeUse');
        });
      }
      var state = barDisplayModeMap[section] || { displayMode: 'checkouts', valueType: 'total' };
      if (isIncompatibleChart && (state.displayMode === 'onLoanPercent' || state.displayMode === 'pricePerCheckout' || state.displayMode === 'relativeUse')) {
        barDisplayModeMap[section] = { displayMode: 'checkouts', valueType: 'total' };
        state = barDisplayModeMap[section];
      }
      if (select) {
        var modeKey = (state.displayMode === 'onLoanPercent' || state.displayMode === 'pricePerCheckout' || state.displayMode === 'relativeUse' || state.displayMode === 'items')
          ? state.displayMode
          : state.displayMode + '-' + (state.valueType === 'average' ? 'avg' : 'total');
        select.value = modeKey;
      }
    }

    function parseBarModeKey(key) {
      if (key === 'onLoanPercent') return { displayMode: 'onLoanPercent', valueType: 'total' };
      if (key === 'pricePerCheckout') return { displayMode: 'pricePerCheckout', valueType: 'total' };
      if (key === 'relativeUse') return { displayMode: 'relativeUse', valueType: 'total' };
      if (key === 'items') return { displayMode: 'items', valueType: 'total' };
      var parts = key.split('-');
      return { displayMode: parts[0], valueType: parts[1] === 'avg' ? 'average' : 'total' };
    }

    function updateBarDisplayMode(key) {
      var section = getActiveChartSection();
      barDisplayModeMap[section] = parseBarModeKey(key);
      renderChart(section);
    }

    function syncScatterControls(section) {
      const group = document.getElementById('scatter-controls-group');
      const xSelect = document.getElementById('scatter-x-mode');
      const ySelect = document.getElementById('scatter-y-mode');
      const sizeSelect = document.getElementById('scatter-size-mode');
      if (!group || !xSelect || !ySelect || !sizeSelect) return;

      const isScatter = (chartTypeMap[section] || 'pie') === 'scatter';
      group.classList.toggle('hidden', !isScatter);

      const state = scatterControlMap[section] || {
        xAxisMode: 'checkouts-total',
        yAxisMode: 'items',
        sizeMode: 'onLoanPercent'
      };

      xSelect.value = state.xAxisMode;
      ySelect.value = state.yAxisMode;
      sizeSelect.value = state.sizeMode;
    }

    function updateScatterControl(key, value) {
      const section = getActiveChartSection();
      const current = scatterControlMap[section] || {
        xAxisMode: 'checkouts-total',
        yAxisMode: 'items',
        sizeMode: 'onLoanPercent'
      };
      scatterControlMap[section] = { ...current, [key]: value };
      renderChart(section);
    }

    function parseScatterMergedMode(mode) {
      if (mode === 'onLoanPercent') {
        return { axisMode: 'onLoanPercent', valueType: 'total' };
      }
      if (mode === 'items') {
        return { axisMode: 'items', valueType: 'total' };
      }
      if (mode === 'pricePerCheckout-total') {
        return { axisMode: 'pricePerCheckout', valueType: 'total' };
      }

      if (typeof mode === 'string' && mode.indexOf('-') > -1) {
        const parts = mode.split('-');
        return {
          axisMode: parts[0],
          valueType: parts[1] === 'avg' ? 'average' : 'total'
        };
      }

      return { axisMode: 'items', valueType: 'total' };
    }

    function getScatterAxisLabel(mode) {
      const parsed = parseScatterMergedMode(mode);
      const axisMode = parsed.axisMode;
      const valueType = parsed.valueType;

      if (axisMode === 'onLoanPercent') {
        return 'On-Loan %';
      }
      if (axisMode === 'pricePerCheckout') {
        return 'Price per Checkout';
      }

      const labels = {
        items: 'Items',
        checkouts: 'Checkouts',
        price: 'Price'
      };

      const typePrefix = valueType === 'total' ? 'Total' : 'Average';
      return typePrefix + ' ' + (labels[axisMode] || 'Value');
    }

    function getScatterAxisValue(item, mode) {
      const parsed = parseScatterMergedMode(mode);
      const axisMode = parsed.axisMode;
      const valueType = parsed.valueType;

      const totalItems = Number(item.count || 0);
      const totalCheckouts = Number(item.totalCharges || 0);
      const totalPrice = Number(item.totalPrice || 0);
      const averagePrice = Number(item.averagePrice || (totalItems > 0 ? totalPrice / totalItems : 0));
      const checkoutsPerItem = totalItems > 0 ? totalCheckouts / totalItems : 0;
      const pricePerCheckout = totalCheckouts > 0 ? totalPrice / totalCheckouts : 0;
      const onLoanPercent = totalItems > 0 ? (Number(item.onLoan || 0) / totalItems) * 100 : 0;

      if (axisMode === 'onLoanPercent') return onLoanPercent;
      if (axisMode === 'pricePerCheckout') return pricePerCheckout;
      if (axisMode === 'items') return totalItems;
      if (axisMode === 'checkouts') return valueType === 'average' ? checkoutsPerItem : totalCheckouts;
      if (axisMode === 'price') return valueType === 'average' ? averagePrice : totalPrice;
      return 0;
    }

    function buildScatterDisplayData(sourceData, section) {
      const state = scatterControlMap[section] || {
        xAxisMode: 'checkouts-total',
        yAxisMode: 'items',
        sizeMode: 'onLoanPercent'
      };

      const rawPoints = (sourceData || []).map((item) => {
        const categoryName = String(item.category || item.name || 'Unknown');
        const xValue = getScatterAxisValue(item, state.xAxisMode);
        const yValue = getScatterAxisValue(item, state.yAxisMode);
        const sizeValue = getScatterAxisValue(item, state.sizeMode);
        const totalItems = Number(item.count || 0);
        const onLoanPercent = totalItems > 0 ? (Number(item.onLoan || 0) / totalItems) * 100 : 0;

        return {
          name: categoryName,
          category: categoryName,
          x: xValue,
          y: yValue,
          size: sizeValue,
          sizeValue,
          onLoanPercent,
          color: item.color,
          originalData: item
        };
      }).filter((item) => Number.isFinite(item.x) && Number.isFinite(item.y) && item.x >= 0 && item.y >= 0);

      if (!rawPoints.length) {
        return [];
      }

      if (state.sizeMode === 'onLoanPercent') {
        return rawPoints.map((point) => ({
          ...point,
          size: 8 + (point.size / 100) * 35
        }));
      }

      const maxSize = Math.max(...rawPoints.map((point) => Number(point.size || 0)), 1);
      return rawPoints.map((point) => ({
        ...point,
        size: 8 + (Number(point.size || 0) / maxSize) * 35
      }));
    }

    // UPDATED: Enhanced render chart function to apply status filtering to all chart types
    function renderChart(chartId) {
      const chartType = chartTypeMap[chartId] || 'pie';
      let chartData;
      
      // Get original data
      if (chartType === 'pie') {
        chartData = pieChartDataMap[chartId] || [];
      } else if (chartType === 'bar') {
        chartData = barChartDataMap[chartId] || [];
      } else if (chartType === 'stacked') {
        chartData = stackedChartDataMap[chartId] || [];
      } else if (chartType === 'scatter') {
        chartData = scatterChartDataMap[chartId] || [];
      } else if (chartType === 'activity') {
        chartData = activityGanttDataMap[chartId] || [];
      } else if (chartType === 'activityCheckouts') {
          chartData = activityWithCheckoutsDataMap[chartId] || [];
      } else if (chartType === 'monthly') {
          chartData = monthlyCheckoutsDataMap[chartId] || [];
      } else if (chartType === 'checkouts') {
          chartData = checkoutsChartDataMap[chartId] || [];
      } else if (chartType === 'checkoutOverTime') {
          chartData = checkoutOverTimeDataMap[chartId] || [];
      }
      
      if (!chartData || chartData.length === 0) {
        const container = document.getElementById('chart-svg-' + chartId);
        if (container) {
          container.innerHTML = '<div style="text-align: center; padding: 20px; color: var(--text-secondary);">No data available</div>';
        }
        return;
      }
      
      // Apply status filtering to all chart types
      let filteredData = chartData.map(item => {
        const filtered = createFilteredChartData(item, chartId, chartType);
        return filtered;
      }).filter(item => {
        // Remove null items (from activity chart filtering)
        if (item === null) return false;
        
        // For most charts, keep items with value > 0
        if (item.value !== undefined && item.value <= 0) return false;
        if (item.count !== undefined && item.count <= 0) return false;
        
        return true;
      });
      
      // Filter by category visibility
      const visibleData = filteredData.filter(item =>
        visibilitySets[chartId].has(item.category || item.name)
      );
      
      const container = document.getElementById('chart-svg-' + chartId);
      if (!container) return;
      
      // Render based on chart type
      try {
        if (chartType === 'pie') {
          const barMode = barDisplayModeMap[chartId] || { displayMode: 'checkouts', valueType: 'total' };
          container.innerHTML = generatePieChartSvg(visibleData, barMode.displayMode, barMode.valueType);
        } else if (chartType === 'bar') {
          container.innerHTML = generateBarChartSvg(visibleData, ${showOnLoanItems});
        } else if (chartType === 'stacked') {
          const barMode = barDisplayModeMap[chartId] || { displayMode: 'items', valueType: 'total' };
          const stackedState = getStackedStatusState(chartId);
          const stackedVisibleData = visibleData
            .map(item => applyStackedStatusToItem(item, chartId))
            .filter(item => getItemStatusTotal(item) > 0);
          container.innerHTML = generateStackedChartSvg(
            stackedVisibleData,
            !!stackedState.showOnLoanItems,
            !!stackedState.showMissingItems,
            !!stackedState.showAvailableItems,
            !!stackedState.showNotAvailableItems,
            barMode.displayMode,
            barMode.valueType
          );
        } else if (chartType === 'scatter') {
          const scatterSourceData = (stackedChartDataMap[chartId] || []).filter(item =>
            visibilitySets[chartId].has(item.category || item.name)
          );
          const scatterData = buildScatterDisplayData(scatterSourceData, chartId);
          const scatterState = scatterControlMap[chartId] || {
            xAxisMode: 'checkouts-total',
            yAxisMode: 'items',
            sizeMode: 'onLoanPercent'
          };
          container.innerHTML = generateScatterChartSvg(
            scatterData,
            getScatterAxisLabel(scatterState.xAxisMode),
            getScatterAxisLabel(scatterState.yAxisMode)
          );
        } else if (chartType === 'activity') {
          const barMode = barDisplayModeMap[chartId] || { displayMode: 'checkouts', valueType: 'total' };
          container.innerHTML = generateActivityGanttSvg(visibleData, !!activityScaleMap[chartId], barMode.displayMode, barMode.valueType);
        } else if (chartType === 'activityCheckouts') {
          const checkoutsVisibleData = (activityWithCheckoutsDataMap[chartId] || []).filter(item =>
            visibilitySets[chartId].has(item.name)
          );
          container.innerHTML = generateActivityWithCheckoutsSvg(checkoutsVisibleData, !!activityWithCheckoutsNormalizeMap[chartId]);
        } else if (chartType === 'monthly') {
          const monthlyVisibleData = (monthlyCheckoutsDataMap[chartId] || []).filter(item =>
            visibilitySets[chartId].has(item.name)
          );
          container.innerHTML = generateMonthlyCheckoutsSvg(monthlyVisibleData);
        } else if (chartType === 'checkouts') {
          const barMode = barDisplayModeMap[chartId] || { displayMode: 'checkouts', valueType: 'total' };
          container.innerHTML = generateCheckoutsChartSvg(visibleData, barMode.displayMode, barMode.valueType);
        } else if (chartType === 'checkoutOverTime') {
          const cotData = checkoutOverTimeDataMap[chartId] || [];
          const initProgress = cotAnimProgressMap[chartId] != null ? cotAnimProgressMap[chartId] : 0;
          container.innerHTML = generateCheckoutOverTimeUnifiedSvg(cotData, visibilitySets[chartId], !!cotNormalizeMap[chartId], initProgress, chartId);
          // Restore area hit target pointer-events to match current view after re-render
          var cotView = checkoutOverTimeViewMap[chartId] || 'gantt';
          container.querySelectorAll('[data-cot-areatarget="' + chartId + '"]').forEach(function(el) {
            el.setAttribute('pointer-events', cotView === 'area' ? 'all' : 'none');
          });
        }

        syncLegendState(chartId);
      } catch (error) {
        console.error('Error rendering chart:', error);
        container.innerHTML = '<div style="text-align: center; padding: 20px; color: var(--text-secondary);">Error rendering chart</div>';
      }
    }

    // Switch between chart sections
    function switchChart(chartType) {
      activeChartSection = chartType;
      // Hide all chart sections
      document.querySelectorAll('.chart-section').forEach(section => {
        section.style.display = 'none';
      });
      
      // Show selected section
      const selectedSection = document.getElementById('chart-section-' + chartType);
      if (selectedSection) {
        selectedSection.style.display = 'block';
      }

      syncActivityScaleControl(chartType);
      syncActivityCheckoutsControl(chartType);
      syncBarModeControl(chartType);
      syncScatterControls(chartType);
      syncStackedStatusControls(chartType);
      
      // Render the chart
      renderChart(chartType);
    }

    // Initialize charts and controls on page load
    document.addEventListener('DOMContentLoaded', function() {
      console.log('Initializing charts...');
      console.log('Chart type map:', chartTypeMap);
      
      // Use the active chart type embedded at export time
      const activeChartType = exportActiveChartType || Object.keys(chartTypeMap)[0];
      activeChartSection = activeChartType;
      syncActivityScaleControl(activeChartType);
      syncActivityCheckoutsControl(activeChartType);
      syncBarModeControl(activeChartType);
      syncScatterControls(activeChartType);
      syncStackedStatusControls(activeChartType);
      
      Object.keys(chartTypeMap).forEach(chartId => {
        console.log('Initializing chart:', chartId);
        
        // Initialize checkoutOverTime view state
        if (chartTypeMap[chartId] === 'checkoutOverTime') {
          checkoutOverTimeViewMap[chartId] = 'gantt';
          cotNormalizeMap[chartId] = false;
          cotAnimProgressMap[chartId] = 0;
          cotRafMap[chartId] = null;
          cotGroupByMap[chartId] = false;
          cotRelPerfMap[chartId] = false;
          cotMinCopiesMap[chartId] = 1;
        }

        // Initialize status display
        updateStats(chartId);
        syncLegendState(chartId);
        syncLegendBulkActionState(chartId);
        
        // Render chart if it's the active one
        if (chartId === activeChartType) {
          renderChart(chartId);
        }
      });
    });

    ${generatePieChartClientScript()}
    ${generateBarChartClientScriptOld()}
    ${generateStackedChartClientScript()}
    ${generateScatterChartClientScript()}
    ${generateActivityGanttClientScript()}
    ${generateActivityWithCheckoutsClientScript()}
    ${generateMonthlyCheckoutsClientScript()}
    ${generateCheckoutsChartClientScript()}


    // Fritsch-Carlson monotone cubic smooth area path builder (ported from CheckoutOverTimeChart.web.tsx)
    function buildCotSmoothAreaPath(topPoints, bottomPoints) {
      if (!topPoints.length) return '';
      if (topPoints.length === 1) {
        var t0 = topPoints[0], b0 = bottomPoints[0];
        return 'M ' + t0.x + ' ' + t0.y + ' L ' + b0.x + ' ' + b0.y + ' Z';
      }
      function monotoneSegs(pts) {
        var n = pts.length;
        if (n <= 1) return '';
        var slopes = [];
        for (var i = 0; i < n - 1; i++) {
          var dx = pts[i+1].x - pts[i].x;
          slopes.push(dx === 0 ? 0 : (pts[i+1].y - pts[i].y) / dx);
        }
        var m = new Array(n);
        m[0] = slopes[0];
        m[n-1] = slopes[n-2];
        for (var i = 1; i < n - 1; i++) {
          m[i] = slopes[i-1] * slopes[i] <= 0 ? 0 : (slopes[i-1] + slopes[i]) / 2;
        }
        for (var i = 0; i < n - 1; i++) {
          if (slopes[i] === 0) { m[i] = 0; m[i+1] = 0; }
          else {
            var alpha = m[i] / slopes[i];
            var beta = m[i+1] / slopes[i];
            var h = Math.sqrt(alpha * alpha + beta * beta);
            if (h > 3) { m[i] = (alpha / h) * 3 * slopes[i]; m[i+1] = (beta / h) * 3 * slopes[i]; }
          }
        }
        var seg = '';
        for (var i = 0; i < n - 1; i++) {
          var ddx = (pts[i+1].x - pts[i].x) / 3;
          var cp1x = pts[i].x + ddx, cp1y = pts[i].y + m[i] * ddx;
          var cp2x = pts[i+1].x - ddx, cp2y = pts[i+1].y - m[i+1] * ddx;
          seg += ' C ' + cp1x.toFixed(2) + ' ' + cp1y.toFixed(2) + ' ' + cp2x.toFixed(2) + ' ' + cp2y.toFixed(2) + ' ' + pts[i+1].x.toFixed(2) + ' ' + pts[i+1].y.toFixed(2);
        }
        return seg;
      }
      var first = topPoints[0];
      var revBottom = bottomPoints.slice().reverse();
      var d = 'M ' + first.x.toFixed(2) + ' ' + first.y.toFixed(2);
      d += monotoneSegs(topPoints);
      d += ' L ' + revBottom[0].x.toFixed(2) + ' ' + revBottom[0].y.toFixed(2);
      d += monotoneSegs(revBottom);
      d += ' Z';
      return d;
    }

    function buildCotSparklineSvg(sparkMonths, color) {
      var SPARK_W = 180, SPARK_H = 32;
      var maxCount = 1;
      sparkMonths.forEach(function(m) { if (m.count > maxCount) maxCount = m.count; });
      var barW = Math.max(1, SPARK_W / sparkMonths.length - 0.5);
      var bars = '';
      bars += '<line x1="0" y1="' + (SPARK_H - 0.5) + '" x2="' + SPARK_W + '" y2="' + (SPARK_H - 0.5) + '" stroke="var(--border-color)" stroke-width="1" stroke-dasharray="2,2" />';
      sparkMonths.forEach(function(m, i) {
        if (m.count === 0) {
          bars += '<rect x="' + (i * (barW + 0.5)).toFixed(1) + '" y="' + (SPARK_H - 3) + '" width="' + barW.toFixed(1) + '" height="3" fill="var(--border-color)" opacity="0.6" />';
          return;
        }
        var barH = Math.max(1, (m.count / maxCount) * SPARK_H);
        bars += '<rect x="' + (i * (barW + 0.5)).toFixed(1) + '" y="' + (SPARK_H - barH).toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + barH.toFixed(1) + '" fill="' + color + '" opacity="0.85" />';
      });
      return '<svg width="' + SPARK_W + '" height="' + SPARK_H + '" viewBox="0 0 ' + SPARK_W + ' ' + SPARK_H + '">' + bars + '</svg>';
    }

    function generateCheckoutOverTimeUnifiedSvg(data, visibleCatsSet, normalize, initProgress, chartId) {
      var fontFamily = '"GothamRounded-Book", "Roboto", -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif';
      var chartTitle = ((chartTitlesMap && chartTitlesMap[chartId]) || '').toLowerCase();
      var isLocationChart = chartTitle.indexOf('location') !== -1 || chartTitle.indexOf('transaction') !== -1;

      // Location Chart Mode (supports Group by Library, Relative Performance, Min Copies)
      if (isLocationChart) {
        var minCopies = cotMinCopiesMap[chartId] || 1;
        var relativePerformance = !!cotRelPerfMap[chartId];
        var groupByLibrary = !!cotGroupByMap[chartId];
        var libraryGroups = libraryGroupsMap[chartId] || [];

        var filteredAllItems = (data || []).filter(function(item) {
          return (item.count || 0) >= minCopies && (!visibleCatsSet || visibleCatsSet.has(item.category));
        });

        var filteredLibraryGroups = (libraryGroups || []).map(function(group) {
          return {
            homeLibrary: group.homeLibrary,
            bookCount: group.bookCount,
            totalCharges: group.totalCharges,
            locations: (group.locations || []).filter(function(loc) {
              return !visibleCatsSet || visibleCatsSet.has(loc.category);
            })
          };
        }).filter(function(group) {
          return group.bookCount >= minCopies && group.locations.length > 0;
        });

        var totalCopiesAll = groupByLibrary
          ? filteredLibraryGroups.reduce(function(s, g) { return s + g.bookCount; }, 0)
          : filteredAllItems.reduce(function(s, i) { return s + (i.count || 0); }, 0);

        var totalCheckoutsAll = groupByLibrary
          ? filteredLibraryGroups.reduce(function(s, g) {
              return s + g.locations.reduce(function(ls, l) { return ls + (l.totalCharges || 0); }, 0);
            }, 0)
          : filteredAllItems.reduce(function(s, i) { return s + (i.totalCharges || 0); }, 0);

        var monthTotalsMap = {};
        if (groupByLibrary) {
          filteredLibraryGroups.forEach(function(g) {
            g.locations.forEach(function(loc) {
              (loc.checkoutsHistoricByMonth || []).forEach(function(mc) {
                monthTotalsMap[mc.month] = (monthTotalsMap[mc.month] || 0) + mc.count;
              });
            });
          });
        } else {
          filteredAllItems.forEach(function(i) {
            (i.checkoutsHistoricByMonth || []).forEach(function(mc) {
              monthTotalsMap[mc.month] = (monthTotalsMap[mc.month] || 0) + mc.count;
            });
          });
        }

        var allMonthsSeenLoc = {};
        var allMonthsArrLoc = [];
        if (groupByLibrary) {
          filteredLibraryGroups.forEach(function(g) {
            g.locations.forEach(function(loc) {
              (loc.checkoutsHistoricByMonth || []).forEach(function(mc) {
                if (!allMonthsSeenLoc[mc.month]) { allMonthsSeenLoc[mc.month] = true; allMonthsArrLoc.push(mc.month); }
              });
            });
          });
        } else {
          filteredAllItems.forEach(function(i) {
            (i.checkoutsHistoricByMonth || []).forEach(function(mc) {
              if (!allMonthsSeenLoc[mc.month]) { allMonthsSeenLoc[mc.month] = true; allMonthsArrLoc.push(mc.month); }
            });
          });
        }
        var sortedMonthsLoc = allMonthsArrLoc.slice().sort();

        if ((!groupByLibrary && !filteredAllItems.length) || (groupByLibrary && !filteredLibraryGroups.length) || !sortedMonthsLoc.length) {
          return '<div class="activity-chart-stage"><svg width="100%" height="240" viewBox="0 0 920 240" preserveAspectRatio="xMidYMid meet"><text x="460" y="120" text-anchor="middle" fill="var(--text-primary)" font-size="16" font-family="' + fontFamily + '">' + (minCopies > 1 ? 'No libraries match the minimum ' + minCopies + ' copies threshold.' : 'No monthly data available') + '</text></svg><div class="activity-chart-tooltip activity-chart-tooltip-hidden" aria-hidden="true"></div></div>';
        }

        var chartWidthLoc = 920;
        var LEFT_PADDING_LOC = 130;
        var RIGHT_PADDING_LOC = 12;
        var TOP_PADDING_LOC = 40;
        var ROW_HEIGHT_LOC = 34;
        var ROW_GAP_LOC = 10;
        var BOTTOM_PADDING_LOC = 16;
        var rangeStartMsLoc = monthToMsCheckouts(sortedMonthsLoc[0]);
        var rangeEndMsLoc = monthEndMsCheckouts(sortedMonthsLoc[sortedMonthsLoc.length - 1]);
        var rangeTotalMsLoc = rangeEndMsLoc - rangeStartMsLoc || 1;
        var usableWidthLoc = chartWidthLoc - LEFT_PADDING_LOC - RIGHT_PADDING_LOC;

        function cotMonthXLoc(month) {
          return LEFT_PADDING_LOC + ((monthToMsCheckouts(month) - rangeStartMsLoc) / rangeTotalMsLoc) * usableWidthLoc;
        }
        function cotMonthWLoc(month) {
          return Math.max(1, ((monthEndMsCheckouts(month) - monthToMsCheckouts(month)) / rangeTotalMsLoc) * usableWidthLoc);
        }

        function renderLocationTimelineSvg(items, homeLibLabel, copyCount) {
          var categoriesWithData = (items || []).filter(function(it) {
            return it.checkoutsHistoricByMonth && it.checkoutsHistoricByMonth.length > 0;
          });
          if (!categoriesWithData.length) {
            return '<div style="padding: 16px; color: var(--text-secondary); font-size: 13px; font-style: italic;">No checkouts recorded for this library.</div>';
          }

          function getEffectiveVal(count, item, month) {
            if (!relativePerformance) return count;
            var copies = copyCount != null ? copyCount : (item.count || 0);
            var copyShare = totalCopiesAll > 0 ? copies / totalCopiesAll : 0;
            var monthTotal = monthTotalsMap[month] || 0;
            var checkoutShare = monthTotal > 0 ? count / monthTotal : 0;
            if (copyShare <= 0 || checkoutShare <= 0) return 0;
            return checkoutShare / copyShare;
          }

          var globalMaxLoc = 0.0001;
          categoriesWithData.forEach(function(it) {
            (it.checkoutsHistoricByMonth || []).forEach(function(mc) {
              var v = getEffectiveVal(mc.count, it, mc.month);
              if (v > globalMaxLoc) globalMaxLoc = v;
            });
          });

          var numRowsLoc = categoriesWithData.length;
          var svgHeightLoc = TOP_PADDING_LOC + numRowsLoc * (ROW_HEIGHT_LOC + ROW_GAP_LOC) - ROW_GAP_LOC + BOTTOM_PADDING_LOC;
          var parts = [];

          // Year gridlines
          var sYear = new Date(rangeStartMsLoc).getFullYear();
          var eYear = new Date(rangeEndMsLoc).getFullYear();
          for (var y = sYear; y <= eYear; y++) {
            var jMs = new Date(y, 0, 1).getTime();
            if (jMs < rangeStartMsLoc || jMs > rangeEndMsLoc) continue;
            var lx = (LEFT_PADDING_LOC + ((jMs - rangeStartMsLoc) / rangeTotalMsLoc) * usableWidthLoc).toFixed(1);
            parts.push(
              '<line x1="' + lx + '" y1="' + TOP_PADDING_LOC + '" x2="' + lx + '" y2="' + (svgHeightLoc - BOTTOM_PADDING_LOC) + '" stroke="var(--border-color)" stroke-width="1" opacity="0.6" />',
              '<text x="' + lx + '" y="' + (TOP_PADDING_LOC - 6) + '" font-size="9" fill="var(--text-secondary)" text-anchor="middle" font-family="' + fontFamily + '">' + y + '</text>'
            );
          }

          categoriesWithData.forEach(function(item, rIdx) {
            var color = item.color || '#4285F4';
            var baseline = TOP_PADDING_LOC + rIdx * (ROW_HEIGHT_LOC + ROW_GAP_LOC) + ROW_HEIGHT_LOC;
            parts.push(
              '<text x="' + (LEFT_PADDING_LOC - 8) + '" y="' + (baseline - ROW_HEIGHT_LOC / 2 + 4).toFixed(1) + '" font-size="11" fill="var(--text-primary)" text-anchor="end" font-weight="500" font-family="' + fontFamily + '">' + cotTruncate(item.category) + '</text>'
            );

            sortedMonthsLoc.forEach(function(month) {
              var entry = (item.checkoutsHistoricByMonth || []).filter(function(mc) { return mc.month === month; })[0];
              var count = entry ? entry.count : 0;
              var segX = cotMonthXLoc(month).toFixed(1);
              var segW = cotMonthWLoc(month).toFixed(1);

              if (count === 0) {
                parts.push('<rect x="' + segX + '" y="' + (baseline - 1) + '" width="' + segW + '" height="1" fill="var(--border-color)" />');
                return;
              }

              var effVal = getEffectiveVal(count, item, month);
              var segH = Math.max(1, (effVal / globalMaxLoc) * ROW_HEIGHT_LOC).toFixed(2);
              var segY = (baseline - segH).toFixed(2);

              var effectiveCopies = copyCount != null ? copyCount : (item.count || 0);
              var monthTot = monthTotalsMap[month] || 0;
              var monthlyCheckoutShare = monthTot > 0 ? (count / monthTot) * 100 : 0;
              var cShare = totalCopiesAll > 0 ? (effectiveCopies / totalCopiesAll) * 100 : 0;
              var monthlyRelPerf = cShare > 0 && monthTot > 0 ? (count / monthTot) / (effectiveCopies / totalCopiesAll) : 0;
              var totalItemCheckouts = item.totalCharges || 0;
              var totalCheckoutShare = totalCheckoutsAll > 0 ? (totalItemCheckouts / totalCheckoutsAll) * 100 : 0;
              var totalRelPerf = cShare > 0 && totalCheckoutsAll > 0 ? (totalItemCheckouts / totalCheckoutsAll) / (effectiveCopies / totalCopiesAll) : 0;

              var payloadObj = {
                name: item.category,
                month: month,
                formattedMonth: formatCheckoutsMonthLabel(month),
                count: count,
                homeLibrary: homeLibLabel,
                relativePerformance: relativePerformance,
                copyCount: effectiveCopies,
                monthlyRelativePerformance: monthlyRelPerf,
                monthlyCheckoutShare: monthlyCheckoutShare,
                copyShare: cShare,
                totalCharges: totalItemCheckouts,
                totalRelativePerformance: totalRelPerf,
                totalCheckoutShare: totalCheckoutShare,
                totalCopiesAll: totalCopiesAll,
                monthTotalAll: monthTot,
                totalCheckoutsAll: totalCheckoutsAll
              };
              var payloadJson = JSON.stringify(payloadObj).replace(/"/g, '&quot;');

              parts.push(
                '<rect x="' + segX + '" y="' + segY + '" width="' + segW + '" height="' + segH + '" fill="' + color + '" style="cursor:pointer" data-checkouts-tooltip="' + payloadJson + '" onmouseenter="showActivityCheckoutsTooltip(event,this)" onmousemove="moveActivityCheckoutsTooltip(event,this)" onmouseleave="hideActivityCheckoutsTooltip(this)" />'
              );
            });
          });

          return '<svg width="100%" height="' + svgHeightLoc + '" viewBox="0 0 ' + chartWidthLoc + ' ' + svgHeightLoc + '" preserveAspectRatio="xMidYMid meet" style="display:block;">' + parts.join(' ') + '</svg>';
        }

        var outputHtml = '';
        if (groupByLibrary && filteredLibraryGroups.length > 0) {
          outputHtml += '<div style="display:flex; flex-direction:column; gap:16px;">';
          filteredLibraryGroups.forEach(function(group) {
            var relUseSuffix = relativePerformance && totalCopiesAll > 0 && totalCheckoutsAll > 0
              ? ' • ' + ((group.totalCharges / totalCheckoutsAll) / (group.bookCount / totalCopiesAll)).toFixed(2) + 'x rel. use'
              : '';
            outputHtml +=
              '<div class="cot-group-card">' +
                '<div class="cot-group-header">' +
                  '<div class="cot-group-title">Holding Library: ' + group.homeLibrary + '</div>' +
                  '<div class="cot-group-subtitle">' + group.bookCount + ' item' + (group.bookCount === 1 ? '' : 's') + ' • ' + Number(group.totalCharges).toLocaleString() + ' total checkout' + (group.totalCharges === 1 ? '' : 's') + relUseSuffix + '</div>' +
                '</div>' +
                renderLocationTimelineSvg(group.locations, group.homeLibrary, group.bookCount) +
              '</div>';
          });
          outputHtml += '</div>';
        } else {
          outputHtml = renderLocationTimelineSvg(filteredAllItems, null, null);
        }

        return '<div class="activity-chart-stage" data-cot-chartid="' + chartId + '">' + outputHtml + '<div class="activity-chart-tooltip activity-chart-tooltip-hidden" aria-hidden="true"></div></div>';
      }

      var visibleData = (data || []).filter(function(d) { return visibleCatsSet && visibleCatsSet.has(d.category); });
      if (!visibleData.length) {
        return '<div class="activity-chart-stage"><svg width="100%" height="240" viewBox="0 0 920 240" preserveAspectRatio="xMidYMid meet"><text x="460" y="120" text-anchor="middle" fill="var(--text-primary)" font-size="16" font-family="' + fontFamily + '">No categories visible</text></svg><div class="activity-chart-tooltip activity-chart-tooltip-hidden" aria-hidden="true"></div></div>';
      }

      var chartWidth = 920;
      var LEFT_PADDING = 120;
      var RIGHT_PADDING = 10;
      var TOP_PADDING = 50;
      var ROW_HEIGHT = 36;
      var ROW_GAP = 6;
      var BOTTOM_PADDING = 16;
      var TICK_COUNT = 5;
      var MAX_LABEL_LEN = 18;
      var progress = initProgress != null ? initProgress : 0;

      var allMonthsSeen = {};
      var allMonthsArr = [];
      (data || []).forEach(function(item) {
        (item.checkoutsHistoricByMonth || []).forEach(function(mc) {
          if (!allMonthsSeen[mc.month]) { allMonthsSeen[mc.month] = true; allMonthsArr.push(mc.month); }
        });
      });
      var sortedMonths = allMonthsArr.slice().sort();

      if (!sortedMonths.length) {
        return '<div class="activity-chart-stage"><svg width="100%" height="240" viewBox="0 0 920 240" preserveAspectRatio="xMidYMid meet"><text x="460" y="120" text-anchor="middle" fill="var(--text-primary)" font-size="16" font-family="' + fontFamily + '">No monthly data available</text></svg><div class="activity-chart-tooltip activity-chart-tooltip-hidden" aria-hidden="true"></div></div>';
      }

      var rangeStartMs = monthToMsCheckouts(sortedMonths[0]);
      var rangeEndMs = monthEndMsCheckouts(sortedMonths[sortedMonths.length - 1]);
      var rangeTotalMs = rangeEndMs - rangeStartMs || 1;
      var usableWidth = chartWidth - LEFT_PADDING - RIGHT_PADDING;

      function cotMonthX(month) {
        return LEFT_PADDING + ((monthToMsCheckouts(month) - rangeStartMs) / rangeTotalMs) * usableWidth;
      }
      function cotMonthW(month) {
        return Math.max(1, ((monthEndMsCheckouts(month) - monthToMsCheckouts(month)) / rangeTotalMs) * usableWidth);
      }
      function cotTruncate(s) {
        return s.length > MAX_LABEL_LEN ? s.slice(0, MAX_LABEL_LEN - 1) + '\u2026' : s;
      }

      var numRows = visibleData.length;
      var contentHeight = numRows * (ROW_HEIGHT + ROW_GAP) - ROW_GAP;
      var svgHeight = TOP_PADDING + contentHeight + BOTTOM_PADDING;
      var baselineY = TOP_PADDING + contentHeight;
      var areaContentHeight = numRows * ROW_HEIGHT;

      // Per-row max for gantt normalize mode
      var rowMaxCounts = visibleData.map(function(item) {
        var counts = (item.checkoutsHistoricByMonth || []).map(function(mc) { return mc.count; });
        return counts.length ? Math.max.apply(null, [1].concat(counts)) : 1;
      });
      var globalMax = rowMaxCounts.length ? Math.max.apply(null, [1].concat(rowMaxCounts)) : 1;

      // Max stacked total across all months (for area mode y-scale)
      var maxTotal = 1;
      sortedMonths.forEach(function(month) {
        var total = visibleData.reduce(function(sum, item) {
          var entry = (item.checkoutsHistoricByMonth || []).filter(function(mc) { return mc.month === month; })[0];
          return sum + (entry ? entry.count : 0);
        }, 0);
        if (total > maxTotal) maxTotal = total;
      });

      // Area heights: areaHeights[rowIdx][monthIdx]
      var areaHeights = visibleData.map(function(item) {
        return sortedMonths.map(function(month) {
          var entry = (item.checkoutsHistoricByMonth || []).filter(function(mc) { return mc.month === month; })[0];
          var count = entry ? entry.count : 0;
          return (count / maxTotal) * areaContentHeight;
        });
      });

      // Cumulative area height of all rows below each row
      var cumulativeBelow = visibleData.map(function(_, i) {
        return sortedMonths.map(function(_, mi) {
          var sum = 0;
          for (var j = i + 1; j < numRows; j++) sum += areaHeights[j][mi];
          return sum;
        });
      });

      // Opacity computed from progress
      var rowLabelOpacity = Math.max(0, 1 - progress / 0.4);
      var yTickOpacity = Math.max(0, (progress - 0.6) / 0.4);
      var barOpacity = (1 - progress * 0.75).toFixed(3);
      var areaPathOpacity = (Math.max(0, (progress - 0.4) / 0.6) * 0.85).toFixed(3);

      // Per-row smooth area path data (pre-computed for initial render)
      var rowAreaPaths = visibleData.map(function(item, rowIdx) {
        var topPoints = [], bottomPoints = [];
        sortedMonths.forEach(function(month, monthIdx) {
          var midX = (cotMonthX(month) + cotMonthW(month) / 2);
          var topY = baselineY - cumulativeBelow[rowIdx][monthIdx] - areaHeights[rowIdx][monthIdx];
          var botY = baselineY - cumulativeBelow[rowIdx][monthIdx];
          topPoints.push({ x: midX, y: topY });
          bottomPoints.push({ x: midX, y: botY });
        });
        return buildCotSmoothAreaPath(topPoints, bottomPoints);
      });

      // Per-row sparkline payload data
      var rowPayloads = visibleData.map(function(item) {
        var months = (item.checkoutsHistoricByMonth || []);
        if (!months.length) return null;
        var firstMonth = months[0].month;
        var lastMonth = months[months.length - 1].month;
        var monthCountMap = {};
        months.forEach(function(m) { monthCountMap[m.month] = m.count; });
        var sparkMonths = [];
        var fParts = firstMonth.split('-'), fy = parseInt(fParts[0], 10), fm = parseInt(fParts[1], 10);
        var lParts = lastMonth.split('-'), ly = parseInt(lParts[0], 10), lm = parseInt(lParts[1], 10);
        while (fy < ly || (fy === ly && fm <= lm)) {
          var key = fy + '-' + (fm < 10 ? '0' + fm : String(fm));
          sparkMonths.push({ month: key, count: monthCountMap[key] || 0 });
          fm++;
          if (fm > 12) { fm = 1; fy++; }
        }
        var total = months.reduce(function(s, m) { return s + m.count; }, 0);
        var peak = months.reduce(function(best, m) { return m.count > best.count ? m : best; }, months[0]);
        return {
          category: item.category,
          color: item.color || '#4285F4',
          total: total,
          peakMonth: peak.month,
          peakCount: peak.count,
          firstMonth: firstMonth,
          lastMonth: lastMonth,
          sparkMonths: sparkMonths
        };
      });

      var svgParts = [];

      // Y-axis ticks (area mode)
      var yTicks = [];
      for (var ti = 0; ti < TICK_COUNT; ti++) {
        yTicks.push(Math.round((maxTotal * ti) / (TICK_COUNT - 1)));
      }
      yTicks.forEach(function(tick) {
        var ty = baselineY - (tick / maxTotal) * areaContentHeight;
        var tlabel = tick >= 1000 ? (tick / 1000).toFixed(tick >= 10000 ? 0 : 1) + 'k' : String(tick);
        svgParts.push(
          '<text x="' + (LEFT_PADDING - 4) + '" y="' + (ty + 4).toFixed(1) + '" font-size="9" fill="var(--text-secondary)" text-anchor="end" font-family="' + fontFamily + '" opacity="' + yTickOpacity.toFixed(3) + '" data-cot-ytick="' + chartId + '">' + tlabel + '</text>',
          '<line x1="' + LEFT_PADDING + '" y1="' + ty.toFixed(1) + '" x2="' + (chartWidth - RIGHT_PADDING) + '" y2="' + ty.toFixed(1) + '" stroke="var(--border-color)" stroke-width="0.5" stroke-dasharray="2,4" opacity="' + yTickOpacity.toFixed(3) + '" data-cot-ytickline="' + chartId + '" />'
        );
      });

      // Year gridlines (shared by both modes)
      var startYear = new Date(rangeStartMs).getFullYear();
      var endYear = new Date(rangeEndMs).getFullYear();
      for (var year = startYear; year <= endYear; year++) {
        var janMs = new Date(year, 0, 1).getTime();
        if (janMs < rangeStartMs || janMs > rangeEndMs) continue;
        var gx = (LEFT_PADDING + ((janMs - rangeStartMs) / rangeTotalMs) * usableWidth).toFixed(1);
        svgParts.push(
          '<line x1="' + gx + '" y1="' + TOP_PADDING + '" x2="' + gx + '" y2="' + (svgHeight - BOTTOM_PADDING) + '" stroke="var(--border-color)" stroke-width="1" opacity="0.6" />',
          '<text x="' + gx + '" y="' + (TOP_PADDING - 8) + '" font-size="10" fill="var(--text-secondary)" text-anchor="middle" font-family="' + fontFamily + '">' + year + '</text>'
        );
      }

      // Top baseline
      svgParts.push('<line x1="' + LEFT_PADDING + '" y1="' + TOP_PADDING + '" x2="' + (chartWidth - RIGHT_PADDING) + '" y2="' + TOP_PADDING + '" stroke="var(--border-color)" stroke-width="1" />');

      // Bars, row labels, hit targets
      visibleData.forEach(function(item, rowIdx) {
        var color = item.color || '#4285F4';
        var rowMax = rowMaxCounts[rowIdx];
        var ganttRowBaseline = TOP_PADDING + rowIdx * (ROW_HEIGHT + ROW_GAP) + ROW_HEIGHT;

        // Row label (fades out as progress increases)
        svgParts.push(
          '<text x="' + (LEFT_PADDING - 6) + '" y="' + (ganttRowBaseline - ROW_HEIGHT / 2 + 4).toFixed(1) + '" font-size="12" fill="var(--text-primary)" text-anchor="end" font-family="' + fontFamily + '" opacity="' + rowLabelOpacity.toFixed(3) + '" data-cot-rowlabel="' + chartId + '">' + cotTruncate(item.category) + '</text>'
        );

        sortedMonths.forEach(function(month, monthIdx) {
          var entry = (item.checkoutsHistoricByMonth || []).filter(function(mc) { return mc.month === month; })[0];
          var count = entry ? entry.count : 0;
          var segX = cotMonthX(month).toFixed(1);
          var segW = cotMonthW(month).toFixed(1);

          // Gantt coordinates
          var ganttMax = normalize ? rowMax : globalMax;
          var h_gantt = count > 0 ? Math.max(1, (count / ganttMax) * ROW_HEIGHT) : 0;
          var y_gantt = ganttRowBaseline - h_gantt;

          // Area coordinates
          var h_area = areaHeights[rowIdx][monthIdx];
          var y_area = baselineY - cumulativeBelow[rowIdx][monthIdx] - h_area;

          // Lerped current position
          var renderY = (y_gantt + (y_area - y_gantt) * progress).toFixed(2);
          var renderH = Math.max(0, h_gantt + (h_area - h_gantt) * progress).toFixed(2);

          // Colored bar (only if has height in either mode)
          if (h_gantt > 0 || h_area > 0) {
            svgParts.push(
              '<rect x="' + segX + '" y="' + renderY + '" width="' + segW + '" height="' + renderH + '" fill="' + color + '" opacity="' + barOpacity + '" data-cotid="' + chartId + '" data-g-y="' + y_gantt.toFixed(2) + '" data-g-h="' + h_gantt.toFixed(2) + '" data-a-y="' + y_area.toFixed(2) + '" data-a-h="' + h_area.toFixed(2) + '" />'
            );
          }

          // Full-height transparent hit target for tooltip
          var cellTop = (TOP_PADDING + rowIdx * (ROW_HEIGHT + ROW_GAP)).toFixed(1);
          var rowTotal = (rowPayloads[rowIdx] && rowPayloads[rowIdx].total) || 0;
          var payloadStr = JSON.stringify({ name: item.category, month: month, count: count, formattedMonth: formatCheckoutsMonthLabel(month), totalCharges: rowTotal }).replace(/"/g, '&quot;');
          svgParts.push(
            '<rect x="' + segX + '" y="' + cellTop + '" width="' + segW + '" height="' + ROW_HEIGHT + '" fill="transparent" style="cursor:pointer" data-checkouts-tooltip="' + payloadStr + '" onmouseenter="showActivityCheckoutsTooltip(event,this)" onmousemove="moveActivityCheckoutsTooltip(event,this)" onmouseleave="hideActivityCheckoutsTooltip(this)"></rect>'
          );
        });
      });

      // Bottom baseline
      svgParts.push('<line x1="' + LEFT_PADDING + '" y1="' + baselineY + '" x2="' + (chartWidth - RIGHT_PADDING) + '" y2="' + baselineY + '" stroke="var(--border-color)" stroke-width="1" />');

      // Smooth area paths (rendered above bars; start at computed opacity for initProgress)
      visibleData.forEach(function(item, rowIdx) {
        var color = item.color || '#4285F4';
        var d = rowAreaPaths[rowIdx];
        if (d) {
          svgParts.push(
            '<path d="' + d + '" fill="' + color + '" opacity="' + areaPathOpacity + '" pointer-events="none" data-cot-areapath="' + chartId + '" data-cot-seriesidx="' + rowIdx + '" />'
          );
        }
      });

      // Transparent area hit targets (top layer, only active in area mode)
      visibleData.forEach(function(item, rowIdx) {
        var d = rowAreaPaths[rowIdx];
        var payload = rowPayloads[rowIdx];
        if (d && payload) {
          var payloadJson = JSON.stringify(payload).replace(/"/g, '&quot;');
          svgParts.push(
            '<path d="' + d + '" fill="transparent" stroke="none" style="cursor:pointer" pointer-events="none" data-cot-areatarget="' + chartId + '" data-cot-seriesidx="' + rowIdx + '" data-cot-seriespayload="' + payloadJson + '" onmouseenter="cotAreaEnter(event,this)" onmousemove="cotAreaMove(event,this)" onmouseleave="cotAreaLeave(event,this)"></path>'
          );
        }
      });

      return '<div class="activity-chart-stage" data-cot-chartid="' + chartId + '"><svg width="100%" height="' + svgHeight + '" viewBox="0 0 ' + chartWidth + ' ' + svgHeight + '" preserveAspectRatio="xMidYMid meet">' + svgParts.join(' ') + '</svg><div class="activity-chart-tooltip activity-chart-tooltip-hidden" aria-hidden="true"></div><div class="cot-area-tooltip" id="cot-area-tooltip-' + chartId + '"></div></div>';
    }

    function cotAnimateCOT(chartId, target) {
      var startVal = cotAnimProgressMap[chartId] != null ? cotAnimProgressMap[chartId] : 0;
      var startTime = null;
      var DURATION = 1400;
      if (cotRafMap[chartId] != null) cancelAnimationFrame(cotRafMap[chartId]);
      function frame(now) {
        if (!startTime) startTime = now;
        var raw = Math.min(1, (now - startTime) / DURATION);
        var t = raw < 0.5 ? 2 * raw * raw : 1 - Math.pow(-2 * raw + 2, 2) / 2;
        var progress = startVal + (target - startVal) * t;
        cotAnimProgressMap[chartId] = progress;
        var barOp = (1 - progress * 0.75).toFixed(3);
        var rects = document.querySelectorAll('[data-cotid="' + chartId + '"]');
        rects.forEach(function(r) {
          var gy = parseFloat(r.getAttribute('data-g-y'));
          var gh = parseFloat(r.getAttribute('data-g-h'));
          var ay = parseFloat(r.getAttribute('data-a-y'));
          var ah = parseFloat(r.getAttribute('data-a-h'));
          r.setAttribute('y', (gy + (ay - gy) * progress).toFixed(2));
          r.setAttribute('height', Math.max(0, gh + (ah - gh) * progress).toFixed(2));
          r.setAttribute('opacity', barOp);
        });
        var areaPathOp = (Math.max(0, (progress - 0.4) / 0.6) * 0.85).toFixed(3);
        // Only update area path opacity when no series is hovered
        if (cotHoveredSeriesMap[chartId] == null) {
          document.querySelectorAll('[data-cot-areapath="' + chartId + '"]').forEach(function(el) {
            el.setAttribute('opacity', areaPathOp);
          });
        }
        var rowLabelOpacity = Math.max(0, 1 - progress / 0.4);
        document.querySelectorAll('[data-cot-rowlabel="' + chartId + '"]').forEach(function(el) {
          el.setAttribute('opacity', rowLabelOpacity.toFixed(3));
        });
        var yTickOpacity = Math.max(0, (progress - 0.6) / 0.4);
        document.querySelectorAll('[data-cot-ytick="' + chartId + '"], [data-cot-ytickline="' + chartId + '"]').forEach(function(el) {
          el.setAttribute('opacity', yTickOpacity.toFixed(3));
        });
        if (raw < 1) {
          cotRafMap[chartId] = requestAnimationFrame(frame);
        } else {
          cotAnimProgressMap[chartId] = target;
          cotRafMap[chartId] = null;
        }
      }
      cotRafMap[chartId] = requestAnimationFrame(frame);
    }


    function setCheckoutOverTimeView(chartId, view) {
      checkoutOverTimeViewMap[chartId] = view;
      var ganttBtn = document.getElementById('cot-btn-gantt-' + chartId);
      var areaBtn = document.getElementById('cot-btn-area-' + chartId);
      if (ganttBtn) ganttBtn.classList.toggle('cot-toggle-active', view === 'gantt');
      if (areaBtn) areaBtn.classList.toggle('cot-toggle-active', view === 'area');
      document.querySelectorAll('[data-cot-areatarget="' + chartId + '"]').forEach(function(el) {
        el.setAttribute('pointer-events', view === 'area' ? 'all' : 'none');
      });
      cotAnimateCOT(chartId, view === 'area' ? 1 : 0);
    }

    function toggleCotGroupBy(chartId, checked) {
      cotGroupByMap[chartId] = !!checked;
      renderChart(chartId);
    }

    function toggleCotRelPerf(chartId, checked) {
      cotRelPerfMap[chartId] = !!checked;
      renderChart(chartId);
    }

    function setCotMinCopies(chartId, minVal) {
      cotMinCopiesMap[chartId] = minVal;
      [1, 2, 3, 5, 10, 50, 100].forEach(function(v) {
        var pill = document.getElementById('cot-mincopies-' + chartId + '-' + v);
        if (pill) pill.classList.toggle('cot-mincopies-pill-active', v === minVal);
      });
      renderChart(chartId);
    }

    function cotAreaEnter(event, el) {
      var chartId = el.getAttribute('data-cot-areatarget');
      if (!chartId || checkoutOverTimeViewMap[chartId] !== 'area') return;
      var seriesIdx = parseInt(el.getAttribute('data-cot-seriesidx'), 10);
      cotHoveredSeriesMap[chartId] = seriesIdx;
      cotUpdateAreaHighlight(chartId, seriesIdx);
      cotShowAreaTooltip(event, el);
    }

    function cotAreaMove(event, el) {
      var chartId = el.getAttribute('data-cot-areatarget');
      if (!chartId || checkoutOverTimeViewMap[chartId] !== 'area') return;
      cotMoveAreaTooltip(event, chartId);
    }

    function cotAreaLeave(event, el) {
      var chartId = el.getAttribute('data-cot-areatarget');
      if (!chartId) return;
      cotHoveredSeriesMap[chartId] = null;
      cotUpdateAreaHighlight(chartId, null);
      cotHideAreaTooltip(chartId);
    }

    function cotUpdateAreaHighlight(chartId, hoveredIdx) {
      document.querySelectorAll('[data-cot-areapath="' + chartId + '"]').forEach(function(path) {
        var idx = parseInt(path.getAttribute('data-cot-seriesidx'), 10);
        if (hoveredIdx === null || hoveredIdx === undefined) {
          path.setAttribute('opacity', '0.85');
          path.setAttribute('stroke', 'none');
          path.removeAttribute('stroke-width');
          path.removeAttribute('stroke-opacity');
        } else if (idx === hoveredIdx) {
          path.setAttribute('opacity', '1.0');
          var fillColor = path.getAttribute('fill');
          path.setAttribute('stroke', fillColor);
          path.setAttribute('stroke-width', '1.5');
          path.setAttribute('stroke-opacity', '0.6');
        } else {
          path.setAttribute('opacity', '0.2');
          path.setAttribute('stroke', 'none');
          path.removeAttribute('stroke-width');
          path.removeAttribute('stroke-opacity');
        }
      });
    }

    function cotShowAreaTooltip(event, el) {
      var chartId = el.getAttribute('data-cot-areatarget');
      var tooltip = document.getElementById('cot-area-tooltip-' + chartId);
      if (!tooltip) return;
      var rawPayload = el.getAttribute('data-cot-seriespayload');
      if (!rawPayload) return;
      var payload;
      try { payload = JSON.parse(rawPayload.replace(/&quot;/g, '"')); } catch(e) { return; }
      tooltip.innerHTML =
        '<div class="cot-area-tooltip-header">' +
          '<div class="cot-area-tooltip-swatch" style="background:' + payload.color + '"></div>' +
          '<div class="cot-area-tooltip-name">' + payload.category + '</div>' +
        '</div>' +
        '<div class="cot-area-tooltip-divider"></div>' +
        '<div class="cot-area-tooltip-label">Total checkouts</div>' +
        '<div class="cot-area-tooltip-value">' + Number(payload.total).toLocaleString() + '</div>' +
        '<div class="cot-area-tooltip-label">Peak month</div>' +
        '<div class="cot-area-tooltip-value">' + formatCheckoutsMonthLabel(payload.peakMonth) + ' \u2014 ' + Number(payload.peakCount).toLocaleString() + '</div>' +
        '<div class="cot-area-tooltip-label">Active range</div>' +
        '<div class="cot-area-tooltip-value">' + formatCheckoutsMonthLabel(payload.firstMonth) + ' \u2013 ' + formatCheckoutsMonthLabel(payload.lastMonth) + '</div>' +
        buildCotSparklineSvg(payload.sparkMonths, payload.color);
      tooltip.classList.add('cot-area-tooltip-visible');
      cotMoveAreaTooltip(event, chartId);
    }

    function cotMoveAreaTooltip(event, chartId) {
      var tooltip = document.getElementById('cot-area-tooltip-' + chartId);
      if (!tooltip || !tooltip.classList.contains('cot-area-tooltip-visible')) return;
      var stage = tooltip.parentElement;
      if (!stage) return;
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

    function cotHideAreaTooltip(chartId) {
      var tooltip = document.getElementById('cot-area-tooltip-' + chartId);
      if (tooltip) {
        tooltip.classList.remove('cot-area-tooltip-visible');
        tooltip.innerHTML = '';
      }
    }
  `;

  // Build the complete HTML document
  const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>${customTitle || title} - Export</title>
  <style>${enhancedStyles}</style>
  <script>${enhancedScript}</script>
</head>
<body>
  <div class="container">
    <h1>${customTitle || "Chart Export"}</h1>
    <h2>${title}</h2>
    ${
      !isSingleCot
        ? `<div class="controls-section">
      ${dataTypeDropdownHtml}
      ${activityScaleToggleHtml}
      ${activityCheckoutsNormalizeHtml}
      ${barControlsHtml}
      ${stackedStatusControlsHtml}
      ${scatterControlsHtml}
    </div>`
        : ""
    }
    ${chartContainersHtml}
    <div class="footer">
      <p>Exported from Collections Paradise on ${new Date().toLocaleDateString()} at ${new Date().toLocaleTimeString()}</p>
    </div>
  </div>
</body>
</html>
`;

  return html;
}

// Sends arbitrary file content via the Firebase email function.
export async function sendFileByEmail(
  content: string,
  fileName: string,
  mimeType: "text/html" | "text/csv" | "image/png",
  email: string,
  firebaseConfig?: FirebaseConfig,
): Promise<void> {
  try {
    console.log(`[ChartExporter] Sending file by email: ${fileName}`);

    let functions;
    if (firebaseConfig) {
      const { functions: dynamicFunctions } =
        initializeFirebaseWithConfig(firebaseConfig);
      functions = dynamicFunctions;
    } else {
      const { functions: defaultFunctions } = initializeFirebaseWithConfig({
        apiKey: "AIzaSyBJe0Y5Q_68CzSk3RRxemW5gmsMBOEsq_Q",
        authDomain: "librarydemo-489ea.firebaseapp.com",
        projectId: "librarydemo-489ea",
        storageBucket: "librarydemo-489ea.firebasestorage.app",
        messagingSenderId: "756911858032",
        appId: "1:756911858032:ios:e42d0e8486319070efafb5",
      });
      functions = defaultFunctions;
    }

    let base64Content: string;
    if (mimeType === "image/png") {
      // PNG content is already base64
      base64Content = content;
    } else if (Platform.OS === "web") {
      base64Content = btoa(unescape(encodeURIComponent(content)));
    } else {
      const tempPath =
        FileSystem.documentDirectory + `temp-export-${Date.now()}`;
      await FileSystem.writeAsStringAsync(tempPath, content);
      base64Content = await FileSystem.readAsStringAsync(tempPath, {
        encoding: FileSystem.EncodingType.Base64,
      });
      await FileSystem.deleteAsync(tempPath);
    }

    const payload = {
      email,
      fileName,
      fileContent: base64Content,
      mimeType,
      format: mimeType.split("/")[1],
    };

    const sendEmailFunction = httpsCallable(functions, "sendExportEmail");
    await sendEmailFunction(payload);

    if (Platform.OS !== "web") {
      Alert.alert("Export Sent", `Your export has been sent to ${email}.`);
    }
  } catch (error) {
    console.error(`[ChartExporter] Error sending file by email:`, error);
    const errorMsg = error instanceof Error ? error.message : "Unknown error";
    if (Platform.OS !== "web") {
      Alert.alert("Export Failed", `Failed to send export: ${errorMsg}`);
    }
    throw error;
  }
}

// Main export function
export async function exportChartAsHtml(
  data: ChartExportData,
  email?: string,
  firebaseConfig?: FirebaseConfig, // NEW: Add optional firebaseConfig parameter
  fileName?: string, // Optional override for the attachment file name
): Promise<void> {
  try {
    console.log(`[ChartExporter] Starting HTML export`);

    // NEW: Get functions instance based on provided config or use default
    let functions;
    if (firebaseConfig) {
      console.log(
        `[ChartExporter] Using Firebase project: ${firebaseConfig.projectId}`,
      );
      const { functions: dynamicFunctions } =
        initializeFirebaseWithConfig(firebaseConfig);
      functions = dynamicFunctions;
    } else {
      console.log(
        `[ChartExporter] No Firebase config provided, using default (librarydemo-489ea)`,
      );
      const { functions: defaultFunctions } = initializeFirebaseWithConfig({
        apiKey: "AIzaSyBJe0Y5Q_68CzSk3RRxemW5gmsMBOEsq_Q",
        authDomain: "librarydemo-489ea.firebaseapp.com",
        projectId: "librarydemo-489ea",
        storageBucket: "librarydemo-489ea.firebasestorage.app",
        messagingSenderId: "756911858032",
        appId: "1:756911858032:ios:e42d0e8486319070efafb5",
      });
      functions = defaultFunctions;
    }

    // Create a title for the export
    const customTitle = `${data.title} - ${new Date().toLocaleDateString()}`;
    const sanitizedTitle = customTitle
      .replace(/[^a-z0-9]/gi, "_")
      .toLowerCase();

    // Generate HTML content with all charts
    const htmlContent = generateHtmlContent(data, customTitle);

    // Use provided email or default
    const emailToUse = email || "andrewjovaras@gmail.com";

    // Convert to base64
    let base64Content: string;
    if (Platform.OS === "web") {
      base64Content = btoa(unescape(encodeURIComponent(htmlContent)));
    } else {
      const localFileName = `${sanitizedTitle}.html`;
      const filePath = FileSystem.documentDirectory + localFileName;
      await FileSystem.writeAsStringAsync(filePath, htmlContent);
      base64Content = await FileSystem.readAsStringAsync(filePath, {
        encoding: FileSystem.EncodingType.Base64,
      });
      await FileSystem.deleteAsync(filePath);
    }

    const fileNameToUse = fileName || `${sanitizedTitle}.html`;

    const payload = {
      email: emailToUse,
      fileName: fileNameToUse,
      fileContent: base64Content,
      mimeType: "text/html",
      cropName: data.title,
      format: "html",
    };

    const projectId = firebaseConfig?.projectId || "librarydemo-489ea";
    console.log(
      `[ChartExporter] Calling sendExportEmail on project: ${projectId}`,
    );
    console.log(`[ChartExporter] Payload:`, {
      ...payload,
      fileContent: `base64(${base64Content.length} chars)`,
    });

    const sendEmailFunction = httpsCallable(functions, "sendExportEmail");
    const result = await sendEmailFunction(payload);

    console.log(`[ChartExporter] Function call result:`, result);

    if (Platform.OS !== "web") {
      Alert.alert(
        "Export Sent",
        `Your HTML chart export has been sent to ${emailToUse}.`,
      );
    }
  } catch (error) {
    console.error(`[ChartExporter] Error in HTML export:`, error);
    const projectId = firebaseConfig?.projectId || "default";
    console.error(`[ChartExporter] Was using project: ${projectId}`);
    const errorMsg = error instanceof Error ? error.message : "Unknown error";
    if (Platform.OS !== "web") {
      Alert.alert("Export Failed", `Failed to send HTML export: ${errorMsg}`);
    }
    throw error;
  }
}

const formatCsvDate = (value?: Date | string): string => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

export function generateCsvContent(data: ChartExportData): string {
  const chartEntries = Object.values(data.charts);
  const tableExport =
    chartEntries.length === 1 ? chartEntries[0].tableExport : undefined;

  if (tableExport) {
    const [chart] = chartEntries;
    const escapeCsvValue = (value: string) =>
      `"${value.replace(/"/g, '""')}"`;
    const formatTableValue = (
      kind: TableExportSnapshot["columns"][number]["kind"],
      value: number,
    ): string => {
      if (!Number.isFinite(value)) return "";
      if (kind === "date") return formatCsvDate(new Date(value));
      if (kind === "money" || kind === "average" || kind === "ratio") {
        return value.toFixed(2);
      }
      return String(value);
    };
    const rows: string[] = [
      [
        escapeCsvValue("Section"),
        escapeCsvValue(tableExport.categoryLabel),
        ...tableExport.columns.map(({ label }) => escapeCsvValue(label)),
      ].join(","),
    ];

    tableExport.rows.forEach((row) => {
      rows.push(
        [
          escapeCsvValue(chart.title),
          escapeCsvValue(row.category),
          ...tableExport.columns.map(({ key, kind }) =>
            formatTableValue(kind, row.values[key] ?? NaN),
          ),
        ].join(","),
      );
    });

    rows.push(
      [
        escapeCsvValue(chart.title),
        escapeCsvValue("Total"),
        ...tableExport.columns.map(({ key, kind }) =>
          formatTableValue(kind, tableExport.totals[key] ?? NaN),
        ),
      ].join(","),
    );
    return rows.join("\r\n");
  }

  // We'll export all visible categories for each chart section
  const rows: string[] = [];
  rows.push(
    [
      "Section",
      "Category",
      "Count",
      "Available",
      "On Loan",
      "Not Available",
      "Missing",
      "Total Checkouts",
      "Total Price",
      "Average Price",
      "Earliest Date",
      "Latest Date",
    ].join(","),
  );

  Object.entries(data.charts).forEach(([sectionKey, chart]) => {
    chart.filteredBaseData.forEach((item) => {
      // Format price values with 2 decimal places
      const totalPrice =
        item.totalPrice !== undefined ? item.totalPrice.toFixed(2) : "";
      const averagePrice =
        item.averagePrice !== undefined ? item.averagePrice.toFixed(2) : "";

      rows.push(
        [
          `"${chart.title.replace(/"/g, '""')}"`,
          `"${item.category.replace(/"/g, '""')}"`,
          item.count ?? "",
          item.available ?? "",
          item.onLoan ?? "",
          item.notAvailable ?? "",
          item.missing ?? "",
          item.totalCharges ?? "",
          totalPrice,
          averagePrice,
          formatCsvDate(item.earliestDate),
          formatCsvDate(item.latestDate),
        ].join(","),
      );
    });
  });

  return rows.join("\r\n");
}

export async function exportChartAsCsv(
  data: ChartExportData,
  email?: string,
  firebaseConfig?: FirebaseConfig, // NEW: Add optional firebaseConfig parameter
  fileName?: string, // Optional override for the attachment file name
): Promise<void> {
  try {
    console.log(`[ChartExporter] Starting CSV export`);

    // NEW: Get functions instance based on provided config or use default
    let functions;
    if (firebaseConfig) {
      console.log(
        `[ChartExporter] Using Firebase project: ${firebaseConfig.projectId}`,
      );
      const { functions: dynamicFunctions } =
        initializeFirebaseWithConfig(firebaseConfig);
      functions = dynamicFunctions;
    } else {
      console.log(
        `[ChartExporter] No Firebase config provided, using default (librarydemo-489ea)`,
      );
      const { functions: defaultFunctions } = initializeFirebaseWithConfig({
        apiKey: "AIzaSyBJe0Y5Q_68CzSk3RRxemW5gmsMBOEsq_Q",
        authDomain: "librarydemo-489ea.firebaseapp.com",
        projectId: "librarydemo-489ea",
        storageBucket: "librarydemo-489ea.firebasestorage.app",
        messagingSenderId: "756911858032",
        appId: "1:756911858032:ios:e42d0e8486319070efafb5",
      });
      functions = defaultFunctions;
    }

    const csvContent = generateCsvContent(data);
    const emailToUse = email || "andrewjovaras@gmail.com";

    const customTitle = `${data.title} - ${new Date().toLocaleDateString()}`;
    const sanitizedTitle = customTitle
      .replace(/[^a-z0-9]/gi, "_")
      .toLowerCase();

    let base64Content: string;
    if (Platform.OS === "web") {
      base64Content = btoa(unescape(encodeURIComponent(csvContent)));
    } else {
      const fileName = `${sanitizedTitle}.csv`;
      const filePath = FileSystem.documentDirectory + fileName;
      await FileSystem.writeAsStringAsync(filePath, csvContent);
      base64Content = await FileSystem.readAsStringAsync(filePath, {
        encoding: FileSystem.EncodingType.Base64,
      });
      await FileSystem.deleteAsync(filePath);
    }

    const fileNameToUse = fileName || `${sanitizedTitle}.csv`;

    const payload = {
      email: emailToUse,
      fileName: fileNameToUse,
      fileContent: base64Content,
      mimeType: "text/csv",
      cropName: data.title,
      format: "csv",
    };

    const projectId = firebaseConfig?.projectId || "librarydemo-489ea";
    console.log(
      `[ChartExporter] Calling sendExportEmail on project: ${projectId}`,
    );
    console.log(`[ChartExporter] Payload:`, {
      ...payload,
      fileContent: `base64(${base64Content.length} chars)`,
    });

    const sendEmailFunction = httpsCallable(functions, "sendExportEmail");
    const result = await sendEmailFunction(payload);

    console.log(`[ChartExporter] Function call result:`, result);

    if (Platform.OS !== "web") {
      Alert.alert(
        "Export Sent",
        `Your CSV chart export has been sent to ${emailToUse}.`,
      );
    }
  } catch (error) {
    console.error(`[ChartExporter] Error in CSV export:`, error);
    const projectId = firebaseConfig?.projectId || "default";
    console.error(`[ChartExporter] Was using project: ${projectId}`);
    const errorMsg = error instanceof Error ? error.message : "Unknown error";
    if (Platform.OS !== "web") {
      Alert.alert("Export Failed", `Failed to send CSV export: ${errorMsg}`);
    }
    throw error;
  }
}

export async function exportChartAsEmailWithAttachments(
  data: ChartExportData,
  email?: string,
  firebaseConfig?: FirebaseConfig, // NEW: Add optional firebaseConfig parameter
): Promise<void> {
  try {
    console.log(`[ChartExporter] Starting email with attachments export`);

    // NEW: Get functions instance based on provided config or use default
    let functions;
    if (firebaseConfig) {
      console.log(
        `[ChartExporter] Using Firebase project: ${firebaseConfig.projectId}`,
      );
      const { functions: dynamicFunctions } =
        initializeFirebaseWithConfig(firebaseConfig);
      functions = dynamicFunctions;
    } else {
      console.log(
        `[ChartExporter] No Firebase config provided, using default (librarydemo-489ea)`,
      );
      const { functions: defaultFunctions } = initializeFirebaseWithConfig({
        apiKey: "AIzaSyBJe0Y5Q_68CzSk3RRxemW5gmsMBOEsq_Q",
        authDomain: "librarydemo-489ea.firebaseapp.com",
        projectId: "librarydemo-489ea",
        storageBucket: "librarydemo-489ea.firebasestorage.app",
        messagingSenderId: "756911858032",
        appId: "1:756911858032:ios:e42d0e8486319070efafb5",
      });
      functions = defaultFunctions;
    }

    const emailToUse = email || "andrewjovaras@gmail.com";

    const customTitle = `${data.title} - ${new Date().toLocaleDateString()}`;
    const sanitizedTitle = customTitle
      .replace(/[^a-z0-9]/gi, "_")
      .toLowerCase();

    const htmlContent = generateHtmlContent(data, customTitle);
    const csvContent = generateCsvContent(data);

    const attachments = [];

    // Add HTML attachment
    let htmlBase64: string;
    if (Platform.OS === "web") {
      htmlBase64 = btoa(unescape(encodeURIComponent(htmlContent)));
    } else {
      const htmlFileName = `${sanitizedTitle}.html`;
      const htmlFilePath = FileSystem.documentDirectory + htmlFileName;
      await FileSystem.writeAsStringAsync(htmlFilePath, htmlContent);
      htmlBase64 = await FileSystem.readAsStringAsync(htmlFilePath, {
        encoding: FileSystem.EncodingType.Base64,
      });
      await FileSystem.deleteAsync(htmlFilePath);
    }

    attachments.push({
      filename: `${sanitizedTitle}.html`,
      content: htmlBase64,
      encoding: "base64",
      contentType: "text/html",
    });

    // Add CSV attachment
    let csvBase64: string;
    if (Platform.OS === "web") {
      csvBase64 = btoa(unescape(encodeURIComponent(csvContent)));
    } else {
      const csvFileName = `${sanitizedTitle}.csv`;
      const csvFilePath = FileSystem.documentDirectory + csvFileName;
      await FileSystem.writeAsStringAsync(csvFilePath, csvContent);
      csvBase64 = await FileSystem.readAsStringAsync(csvFilePath, {
        encoding: FileSystem.EncodingType.Base64,
      });
      await FileSystem.deleteAsync(csvFilePath);
    }

    attachments.push({
      filename: `${sanitizedTitle}.csv`,
      content: csvBase64,
      encoding: "base64",
      contentType: "text/csv",
    });

    const payload = {
      email: emailToUse,
      attachments: attachments,
      cropName: data.title,
      format: "html+csv",
    };

    const projectId = firebaseConfig?.projectId || "librarydemo-489ea";
    console.log(
      `[ChartExporter] Calling sendExportEmail on project: ${projectId}`,
    );
    console.log(`[ChartExporter] Payload:`, {
      ...payload,
      attachments: payload.attachments.map((a) => ({
        ...a,
        content: `base64(${a.content.length} chars)`,
      })),
    });

    const sendEmailFunction = httpsCallable(functions, "sendExportEmail");
    const result = await sendEmailFunction(payload);

    console.log(`[ChartExporter] Function call result:`, result);

    if (Platform.OS !== "web") {
      Alert.alert(
        "Export Sent",
        `Your chart export (HTML + CSV) has been sent to ${emailToUse}.`,
      );
    }
  } catch (error) {
    console.error(`[ChartExporter] Error in email attachments export:`, error);
    const projectId = firebaseConfig?.projectId || "default";
    console.error(`[ChartExporter] Was using project: ${projectId}`);
    const errorMsg = error instanceof Error ? error.message : "Unknown error";
    if (Platform.OS !== "web") {
      Alert.alert("Export Failed", `Failed to send export: ${errorMsg}`);
    }
    throw error;
  }
}
