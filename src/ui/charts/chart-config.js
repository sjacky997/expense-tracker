/* =========================================================
 * src/ui/charts/chart-config.js — Chart.js 統一配置（方案一）
 * ---------------------------------------------------------
 * 職責：
 *   1. 調色盤：收入 / 支出 / 淨額、分類顏色、比較柱狀圖顏色
 *   2. 字體、字級、顏色、響應式、動畫偏好（prefers-reduced-motion）
 *   3. 金額格式化：
 *        formatTooltipAmount / formatTickAmount / formatPercent
 *   4. 三種圖表 config 工廠：
 *        buildLineChartConfig()      月/年收支曲線
 *        buildDoughnutChartConfig()  支出分類佔比
 *        buildBarChartConfig()       店/國/時期價格比較
 *   5. 套用 Chart.defaults（字體、顏色）
 *   6. 空資料 / Chart.js 未載入的安全檢查
 *
 * 與其他模組關係：
 *   - 不強制 import 其他模組；零依賴，可直接使用。
 *   - 與 index.html、compare.html 的既有顏色與 tooltip 格式一致。
 *   - 已掛載 window.AppChartConfig，方便自包含 HTML 使用。
 *
 * 注意：
 *   - 這是 ES module，需用 <script type="module"> 載入。
 *   - Chart.js 本體仍由 HTML 以 CDN 或本地載入；本檔只產生 config。
 *   - 不直接操作 canvas；呼叫端用 new Chart(canvas, config)。
 * ========================================================= */

/* ---------- 1. 顏色與字體常數 ---------- */
export const CHART_COLORS = Object.freeze({
  income: '#16a34a',
  expense: '#dc2626',
  net: '#2563eb',
  primary: '#2563eb',
  warning: '#d97706',
  muted: '#6b7280',
  text: '#1f2328',

  incomeFill: 'rgba(22, 163, 74, 0.08)',
  expenseFill: 'rgba(220, 38, 38, 0.08)',
  netFill: 'rgba(37, 99, 235, 0.06)',

  compareBar: 'rgba(37, 99, 235, 0.55)',
  compareBorder: '#2563eb',
  compareBarHover: 'rgba(37, 99, 235, 0.75)',

  grid: 'rgba(0, 0, 0, 0.06)',
  border: '#e3e6ea',
  white: '#ffffff',
});

export const CATEGORY_COLORS = Object.freeze({
  '餐飲': '#f97316',
  '居住': '#2563eb',
  '交通': '#0ea5e9',
  '購物': '#8b5cf6',
  '休閒娛樂': '#ec4899',
  '其他': '#64748b',
  '未分類': '#9ca3af',
  '薪資': '#16a34a',
  '投資': '#0891b2',
  '其他收入': '#0d9488',
});

export const FALLBACK_CATEGORY_COLORS = Object.freeze([
  '#f59e0b',
  '#10b981',
  '#ef4444',
  '#6366f1',
  '#14b8a6',
  '#f43f5e',
  '#a855f7',
  '#84cc16',
  '#06b6d4',
  '#eab308',
]);

export const CHART_FONTS = Object.freeze({
  family: '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang HK", "PingFang TC", "Microsoft JhengHei", sans-serif',
  size: 12,
  legendSize: 12,
  tooltipSize: 12,
  tickSize: 11,
});

export const CHART_DEFAULTS = Object.freeze({
  tension: 0.3,
  pointRadius: 2,
  pointHoverRadius: 4,
  borderWidth: 2,
  barBorderRadius: 6,
  doughnutCutout: '58%',
  doughnutBorderWidth: 2,
  maxXLabelLength: 12,
  tooltipPadding: 10,
  tooltipCornerRadius: 8,
});

/* ---------- 2. 環境偏好 ---------- */
export function prefersReducedMotion() {
  try {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
  } catch {
    // ignore
  }
  return false;
}

export function isChartAvailable() {
  return typeof globalThis !== 'undefined' && typeof globalThis.Chart !== 'undefined';
}

function getChartCtor() {
  if (typeof globalThis !== 'undefined' && globalThis.Chart) return globalThis.Chart;
  if (typeof window !== 'undefined' && window.Chart) return window.Chart;
  return null;
}

/**
 * 套用 Chart.defaults（字體、顏色、動畫）
 * 應在 new Chart(...) 之前呼叫一次。
 */
export function applyChartDefaults() {
  const Chart = getChartCtor();
  if (!Chart || !Chart.defaults) return false;

  try {
    if (Chart.defaults.font) {
      Chart.defaults.font.family = CHART_FONTS.family;
      Chart.defaults.font.size = CHART_FONTS.size;
    }
    if (Chart.defaults.color !== undefined) {
      Chart.defaults.color = CHART_COLORS.muted;
    }
    if (Chart.defaults.borderColor !== undefined) {
      Chart.defaults.borderColor = CHART_COLORS.grid;
    }
    if (Chart.defaults.animation && prefersReducedMotion()) {
      Chart.defaults.animation = false;
    }
  } catch {
    return false;
  }
  return true;
}

/* ---------- 3. 金額與百分比格式化 ---------- */

export function getMinorUnitByCurrency(currency = 'HKD') {
  const c = String(currency || 'HKD').toUpperCase();
  return c === 'JPY' || c === 'KRW' || c === 'VND' ? 0 : 2;
}

/**
 * 將 chart 數值（主單位）格式化為「幣別 + 數字」
 * 例：formatChartAmount(1234.5, 'HKD', 2) → "HKD 1,234.50"
 */
export function formatChartAmount(value, currency = 'HKD', digits) {
  const v = Number(value);
  if (!Number.isFinite(v)) return `${currency} 0`;
  const d = digits !== undefined ? digits : getMinorUnitByCurrency(currency);
  try {
    return `${currency} ${v.toLocaleString(undefined, {
      minimumFractionDigits: d,
      maximumFractionDigits: d,
    })}`;
  } catch {
    return `${currency} ${v.toFixed(d)}`;
  }
}

export function formatTickAmount(value, currency = 'HKD') {
  const v = Number(value);
  if (!Number.isFinite(v)) return '';
  const digits = currency === 'JPY' ? 0 : 0; // Y 軸刻度通常取整，保持簡潔
  try {
    return `${currency} ${v.toLocaleString(undefined, {
      maximumFractionDigits: digits,
    })}`;
  } catch {
    return `${currency} ${Math.round(v)}`;
  }
}

export function formatPercent(value, digits = 1) {
  const v = Number(value);
  if (!Number.isFinite(v)) return '0%';
  return `${v.toFixed(digits)}%`;
}

export function truncateLabel(label, maxLength = CHART_DEFAULTS.maxXLabelLength) {
  const s = String(label ?? '');
  if (s.length <= maxLength) return s;
  return `${s.slice(0, Math.max(0, maxLength - 1))}…`;
}

/* ---------- 4. 通用外掛設定 ---------- */

function buildLegend(overrides = {}) {
  return {
    position: 'bottom',
    labels: {
      boxWidth: 12,
      boxHeight: 12,
      padding: 16,
      font: { size: CHART_FONTS.legendSize },
      usePointStyle: false,
      ...overrides,
    },
  };
}

function buildTooltip(overrides = {}) {
  return {
    padding: CHART_DEFAULTS.tooltipPadding,
    cornerRadius: CHART_DEFAULTS.tooltipCornerRadius,
    titleFont: { size: CHART_FONTS.tooltipSize, weight: '600' },
    bodyFont: { size: CHART_FONTS.tooltipSize },
    ...overrides,
  };
}

function buildGrid(overrides = {}) {
  return {
    color: CHART_COLORS.grid,
    drawBorder: false,
    ...overrides,
  };
}

function getBaseAnimation() {
  if (prefersReducedMotion()) return false;
  return {
    duration: 300,
  };
}

/* ---------- 5. 線圖：Dashboard 收支曲線 ---------- */

/**
 * 建立 Dashboard 收支線圖 config
 *
 * @param {Object} params
 * @param {string[]} params.labels
 * @param {Object} params.data  { income: number[], expense: number[], net: number[] }
 *        數值為「顯示幣主單位」，例如 HKD 元。
 * @param {string} [params.currency='HKD']
 * @param {Object} [params.options]
 * @param {boolean} [params.options.showIncome=true]
 * @param {boolean} [params.options.showExpense=true]
 * @param {boolean} [params.options.showNet=true]
 * @param {boolean} [params.options.fill=true]
 * @param {number} [params.options.tension=0.3]
 * @param {boolean} [params.options.animation=true]
 * @returns {Object|null} Chart.js config；Chart.js 不存在時回傳 null
 */
export function buildLineChartConfig(params = {}) {
  if (!getChartCtor()) return null;

  const {
    labels = [],
    data = {},
    currency = 'HKD',
    options = {},
  } = params;

  const {
    showIncome = true,
    showExpense = true,
    showNet = true,
    fill = true,
    tension = CHART_DEFAULTS.tension,
    animation = true,
  } = options;

  const digits = getMinorUnitByCurrency(currency);
  const datasets = [];

  if (showIncome) {
    datasets.push({
      label: '收入',
      data: Array.isArray(data.income) ? data.income : [],
      borderColor: CHART_COLORS.income,
      backgroundColor: CHART_COLORS.incomeFill,
      tension,
      fill,
      pointRadius: CHART_DEFAULTS.pointRadius,
      pointHoverRadius: CHART_DEFAULTS.pointHoverRadius,
      borderWidth: CHART_DEFAULTS.borderWidth,
    });
  }

  if (showExpense) {
    datasets.push({
      label: '支出',
      data: Array.isArray(data.expense) ? data.expense : [],
      borderColor: CHART_COLORS.expense,
      backgroundColor: CHART_COLORS.expenseFill,
      tension,
      fill,
      pointRadius: CHART_DEFAULTS.pointRadius,
      pointHoverRadius: CHART_DEFAULTS.pointHoverRadius,
      borderWidth: CHART_DEFAULTS.borderWidth,
    });
  }

  if (showNet) {
    datasets.push({
      label: '淨額',
      data: Array.isArray(data.net) ? data.net : [],
      borderColor: CHART_COLORS.net,
      backgroundColor: CHART_COLORS.netFill,
      tension,
      fill: false,
      pointRadius: CHART_DEFAULTS.pointRadius,
      pointHoverRadius: CHART_DEFAULTS.pointHoverRadius,
      borderWidth: CHART_DEFAULTS.borderWidth,
      borderDash: [4, 4],
    });
  }

  return {
    type: 'line',
    data: { labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      animation: animation && !prefersReducedMotion() ? getBaseAnimation() : false,
      plugins: {
        legend: buildLegend(),
        tooltip: buildTooltip({
          callbacks: {
            label: (ctx) => {
              const v = Number(ctx.parsed.y);
              const name = ctx.dataset?.label || '';
              return `${name}: ${formatChartAmount(v, currency, digits)}`;
            },
          },
        }),
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: {
            font: { size: CHART_FONTS.tickSize },
            maxRotation: 0,
            autoSkip: true,
          },
        },
        y: {
          beginAtZero: true,
          grid: buildGrid(),
          ticks: {
            font: { size: CHART_FONTS.tickSize },
            callback: (v) => formatTickAmount(v, currency),
          },
        },
      },
    },
  };
}

/* ---------- 6. 環形圖：支出分類佔比 ---------- */

/**
 * 建立支出分類環形圖 config
 *
 * @param {Object} params
 * @param {string[]} params.labels
 * @param {number[]} params.data    顯示幣主單位
 * @param {string} [params.currency='HKD']
 * @param {string[]} [params.colors] 可選自訂顏色
 * @param {Object} [params.options]
 * @param {boolean} [params.options.legendRight=true]
 * @param {string} [params.options.cutout='58%']
 * @returns {Object|null}
 */
export function buildDoughnutChartConfig(params = {}) {
  if (!getChartCtor()) return null;

  const {
    labels = [],
    data = [],
    currency = 'HKD',
    colors,
    options = {},
  } = params;

  const { legendRight = true, cutout = CHART_DEFAULTS.doughnutCutout } = options;

  const digits = getMinorUnitByCurrency(currency);
  const values = (Array.isArray(data) ? data : []).map((v) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  });
  const total = values.reduce((s, v) => s + v, 0);

  const bgColors = Array.isArray(colors) && colors.length === labels.length
    ? colors
    : labels.map((label, i) =>
        CATEGORY_COLORS[label] || FALLBACK_CATEGORY_COLORS[i % FALLBACK_CATEGORY_COLORS.length]
      );

  return {
    type: 'doughnut',
    data: {
      labels,
      datasets: [
        {
          data: values,
          backgroundColor: bgColors,
          borderColor: CHART_COLORS.white,
          borderWidth: CHART_DEFAULTS.doughnutBorderWidth,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout,
      animation: prefersReducedMotion() ? false : getBaseAnimation(),
      plugins: {
        legend: buildLegend(
          legendRight
            ? { position: 'right', labels: { boxWidth: 12, boxHeight: 12, padding: 12, font: { size: CHART_FONTS.legendSize } } }
            : {}
        ),
        tooltip: buildTooltip({
          callbacks: {
            label: (ctx) => {
              const v = Number(ctx.parsed);
              const pct = total > 0 ? (v / total) * 100 : 0;
              const name = ctx.label || '';
              return `${name}: ${formatChartAmount(v, currency, digits)}（${formatPercent(pct)}）`;
            },
          },
        }),
      },
    },
  };
}

/* ---------- 7. 柱狀圖：價格比較 ---------- */

/**
 * 建立價格比較柱狀圖 config
 *
 * @param {Object} params
 * @param {string[]} params.labels
 * @param {number[]} params.data    顯示幣主單位（通常是 HKD）
 * @param {string} [params.currency='HKD']
 * @param {Object} [params.options]
 * @param {boolean} [params.options.horizontal=false]
 * @param {string} [params.options.datasetLabel='HKD 價格']
 * @param {number} [params.options.maxXLabelLength=12]
 * @returns {Object|null}
 */
export function buildBarChartConfig(params = {}) {
  if (!getChartCtor()) return null;

  const {
    labels = [],
    data = [],
    currency = 'HKD',
    options = {},
  } = params;

  const {
    horizontal = false,
    datasetLabel = `${currency} 價格`,
    maxXLabelLength = CHART_DEFAULTS.maxXLabelLength,
  } = options;

  const digits = getMinorUnitByCurrency(currency);
  const values = (Array.isArray(data) ? data : []).map((v) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  });

  const displayLabels = (Array.isArray(labels) ? labels : []).map((l) =>
    horizontal ? l : truncateLabel(l, maxXLabelLength)
  );

  const valueAxis = {
    beginAtZero: true,
    grid: buildGrid(),
    ticks: {
      font: { size: CHART_FONTS.tickSize },
      callback: (v) => formatTickAmount(v, currency),
    },
  };

  const categoryAxis = {
    grid: { display: false },
    ticks: {
      font: { size: CHART_FONTS.tickSize },
      maxRotation: horizontal ? 0 : 45,
      minRotation: 0,
      autoSkip: false,
    },
  };

  return {
    type: 'bar',
    data: {
      labels: displayLabels,
      datasets: [
        {
          label: datasetLabel,
          data: values,
          backgroundColor: CHART_COLORS.compareBar,
          hoverBackgroundColor: CHART_COLORS.compareBarHover,
          borderColor: CHART_COLORS.compareBorder,
          borderWidth: 1,
          borderRadius: CHART_DEFAULTS.barBorderRadius,
        },
      ],
    },
    options: {
      indexAxis: horizontal ? 'y' : 'x',
      responsive: true,
      maintainAspectRatio: false,
      animation: prefersReducedMotion() ? false : getBaseAnimation(),
      plugins: {
        legend: { display: false },
        tooltip: buildTooltip({
          callbacks: {
            label: (ctx) => formatChartAmount(ctx.parsed.y ?? ctx.parsed.x, currency, digits),
          },
        }),
      },
      scales: horizontal
        ? { x: valueAxis, y: categoryAxis }
        : { x: categoryAxis, y: valueAxis },
    },
  };
}

/* ---------- 8. 顏色與資料安全輔助 ---------- */

export function colorForCategory(category, index = 0) {
  const label = String(category ?? '');
  return CATEGORY_COLORS[label] || FALLBACK_CATEGORY_COLORS[index % FALLBACK_CATEGORY_COLORS.length];
}

export function buildCategoryColors(labels = []) {
  return labels.map((label, i) => colorForCategory(label, i));
}

export function hasChartData(labels = [], datasets = []) {
  if (!Array.isArray(labels) || labels.length === 0) return false;
  if (!Array.isArray(datasets) || datasets.length === 0) return false;
  return datasets.some((d) => Array.isArray(d.data) && d.data.some((v) => Number(v) !== 0));
}

/**
 * 安全的 destroy helper：避免 chart 已 destroy 或 null 時拋錯
 */
export function destroyChart(chart) {
  if (!chart) return;
  try {
    if (typeof chart.destroy === 'function') chart.destroy();
  } catch {
    // ignore
  }
}

/* ---------- 9. 掛載到 window ---------- */
if (typeof window !== 'undefined') {
  window.AppChartConfig = Object.assign(window.AppChartConfig || {}, {
    CHART_COLORS,
    CATEGORY_COLORS,
    FALLBACK_CATEGORY_COLORS,
    CHART_FONTS,
    CHART_DEFAULTS,

    prefersReducedMotion,
    isChartAvailable,
    applyChartDefaults,

    getMinorUnitByCurrency,
    formatChartAmount,
    formatTickAmount,
    formatPercent,
    truncateLabel,

    buildLineChartConfig,
    buildDoughnutChartConfig,
    buildBarChartConfig,

    colorForCategory,
    buildCategoryColors,
    hasChartData,
    destroyChart,
  });
}

/* ---------- 10. 預設匯出 ---------- */
export default {
  CHART_COLORS,
  CATEGORY_COLORS,
  FALLBACK_CATEGORY_COLORS,
  CHART_FONTS,
  CHART_DEFAULTS,

  prefersReducedMotion,
  isChartAvailable,
  applyChartDefaults,

  getMinorUnitByCurrency,
  formatChartAmount,
  formatTickAmount,
  formatPercent,
  truncateLabel,

  buildLineChartConfig,
  buildDoughnutChartConfig,
  buildBarChartConfig,

  colorForCategory,
  buildCategoryColors,
  hasChartData,
  destroyChart,
};
