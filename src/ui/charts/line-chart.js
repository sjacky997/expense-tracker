/* =========================================================
 * src/ui/charts/line-chart.js — 折線圖控制器（方案一）
 * ---------------------------------------------------------
 * 職責：
 *   1. 封裝 Chart.js 折線圖的建立 / 更新 / 銷毀
 *   2. 解析目標：canvas 元素、元素 ID、CSS 選擇器、容器 div
 *   3. 資料正規化：
 *        - { labels, data: { income, expense, net } }
 *        - { labels, income, expense, net }
 *        - { buckets: [{ key, income, expense, net }], labelFormatter? }
 *        - amountsAreMinor: true → 自動由最小單位除以 100 / 1
 *        - net 未提供時自動計算 income - expense
 *   4. 選項：currency、showIncome/showExpense/showNet、fill、tension、
 *            animation、hideWhenAllZero、autoApplyDefaults
 *   5. 安全防呆：
 *        - Chart.js 未載入 → 回傳 false，不拋錯
 *        - canvas 已有舊 Chart 實例 → 先 destroy，避免重複掛載
 *        - labels 為空 → 銷毀現有圖表並回傳 false
 *   6. 多個 canvas 各自維護實例（WeakMap）
 *   7. 便利函式：
 *        createLineChart(target, options)
 *        renderLineChart(target, params, options)
 *        destroyLineChart(target)
 *
 * 與其他模組關係：
 *   - chart-config.js：buildLineChartConfig、applyChartDefaults、
 *     destroyChart、isChartAvailable、getMinorUnitByCurrency
 *   - Chart.js 本體由 HTML 載入（CDN 或本地）
 *
 * 注意：
 *   - 這是 ES module，需用 <script type="module"> 載入。
 *   - 已同時掛載 window.AppCharts 與 window.AppLineChart。
 *   - 預設輸入資料為主單位（例如 HKD 元）；若你傳入最小單位
 *     陣列（分），請設 { amountsAreMinor: true }。
 * ========================================================= */

import {
  buildLineChartConfig,
  applyChartDefaults,
  destroyChart,
  isChartAvailable,
  getMinorUnitByCurrency,
} from './chart-config.js';

/* ---------- 1. 預設選項 ---------- */
export const DEFAULT_LINE_CHART_OPTIONS = Object.freeze({
  currency: 'HKD',
  showIncome: true,
  showExpense: true,
  showNet: true,
  fill: true,
  tension: 0.3,
  animation: true,

  amountsAreMinor: false,
  hideWhenAllZero: false,
  autoApplyDefaults: true,
  labelFormatter: null,
});

/* ---------- 2. 工具 ---------- */

function getChartCtor() {
  if (typeof globalThis !== 'undefined' && globalThis.Chart) return globalThis.Chart;
  if (typeof window !== 'undefined' && window.Chart) return window.Chart;
  return null;
}

/**
 * 解析目標為 canvas 元素
 * 支援：
 *   - HTMLCanvasElement
 *   - 元素 ID 字串（"mainChart"）
 *   - CSS 選擇器（"#mainChart" / ".chart-wrap canvas"）
 *   - 容器元素（div）：取其內部第一個 canvas，沒有則建立一個
 * @param {string|HTMLElement|HTMLCanvasElement|null} target
 * @returns {HTMLCanvasElement|null}
 */
export function resolveCanvas(target) {
  if (!target) return null;

  if (typeof document === 'undefined') return null;

  if (typeof target === 'string') {
    const sel = target.trim();
    if (!sel) return null;

    let el = null;
    if (sel.startsWith('#') || sel.startsWith('.') || sel.includes(' ')) {
      el = document.querySelector(sel);
    } else {
      el = document.getElementById(sel) || document.querySelector(`#${sel}`);
    }
    return resolveCanvas(el);
  }

  if (target && target.nodeType === 1) {
    if (target.tagName === 'CANVAS') return target;

    const existing = target.querySelector('canvas');
    if (existing) return existing;

    const canvas = document.createElement('canvas');
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    target.appendChild(canvas);
    return canvas;
  }

  return null;
}

function toFiniteNumber(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function isAllZero(arr) {
  return Array.isArray(arr) && arr.every((v) => toFiniteNumber(v) === 0);
}

function seriesAllZero(data) {
  if (!data) return true;
  return isAllZero(data.income) && isAllZero(data.expense) && isAllZero(data.net);
}

/* ---------- 3. 資料正規化 ---------- */

/**
 * 將多種輸入格式正規化為：
 *   { labels: string[], data: { income: number[], expense: number[], net: number[] } }
 * 輸出數值一律為主單位（已依 amountsAreMinor 換算）。
 */
export function normalizeLineChartInput(params = {}, options = {}) {
  const amountsAreMinor = !!options.amountsAreMinor;
  const currency = options.currency || 'HKD';
  const factor = getMinorUnitByCurrency(currency) === 0 ? 1 : 100;
  const labelFormatter = typeof options.labelFormatter === 'function'
    ? options.labelFormatter
    : (typeof params.labelFormatter === 'function' ? params.labelFormatter : null);

  const src = params && typeof params === 'object' ? params : {};

  let labels = [];
  let incomeRaw = [];
  let expenseRaw = [];
  let netRaw = [];
  let hasExplicitNet = false;

  if (Array.isArray(src.buckets)) {
    const buckets = src.buckets;
    labels = buckets.map((b, i) => {
      if (labelFormatter) return String(labelFormatter(b, i));
      if (b && (b.label !== undefined && b.label !== null)) return String(b.label);
      if (b && (b.key !== undefined && b.key !== null)) return String(b.key);
      return String(i + 1);
    });

    incomeRaw = buckets.map((b) => toFiniteNumber(b?.income));
    expenseRaw = buckets.map((b) => toFiniteNumber(b?.expense));

    const explicitNet = buckets.map((b) => b?.net);
    hasExplicitNet = explicitNet.some((v) => v !== undefined && v !== null);
    netRaw = explicitNet.map((v) => toFiniteNumber(v));
  } else {
    labels = Array.isArray(src.labels) ? src.labels.map((l) => String(l)) : [];

    const d = (src.data && typeof src.data === 'object') ? src.data : {};

    const pick = (key) => {
      if (Array.isArray(src[key])) return src[key];
      if (Array.isArray(d[key])) return d[key];
      return [];
    };

    incomeRaw = pick('income');
    expenseRaw = pick('expense');
    netRaw = pick('net');
    hasExplicitNet = netRaw.length > 0;
  }

  const len = labels.length;
  const convert = (arr, idx) => {
    let v = 0;
    if (Array.isArray(arr) && arr[idx] !== undefined) {
      v = toFiniteNumber(arr[idx]);
    }
    if (amountsAreMinor) v = v / factor;
    return v;
  };

  const income = new Array(len).fill(0);
  const expense = new Array(len).fill(0);
  const net = new Array(len).fill(0);

  for (let i = 0; i < len; i++) {
    income[i] = convert(incomeRaw, i);
    expense[i] = convert(expenseRaw, i);
    if (hasExplicitNet && Array.isArray(netRaw) && netRaw[i] !== undefined) {
      net[i] = convert(netRaw, i);
    } else {
      net[i] = income[i] - expense[i];
    }
  }

  return {
    labels,
    data: { income, expense, net },
  };
}

/* ---------- 4. LineChart 類別 ---------- */
export class LineChart {
  /**
   * @param {string|HTMLElement|HTMLCanvasElement} target
   * @param {Object} [options]
   */
  constructor(target, options = {}) {
    this.canvas = resolveCanvas(target);
    if (!this.canvas) {
      throw new Error('[LineChart] 找不到有效的 canvas 或容器');
    }

    this._options = { ...DEFAULT_LINE_CHART_OPTIONS, ...(options || {}) };
    this._chart = null;
    this._lastParams = null;
    this._lastNormalized = null;
    this._defaultsApplied = false;
    this._destroyed = false;
  }

  /* ----- getters ----- */
  get chart() { return this._chart; }
  get options() { return { ...this._options }; }
  get currency() { return this._options.currency; }
  get hasChart() { return !!this._chart; }
  get lastData() { return this._lastNormalized; }

  /**
   * 更新選項；若需要即時套用，傳 { rerender: true }
   */
  setOptions(options = {}, { rerender = false } = {}) {
    this._options = { ...this._options, ...(options || {}) };

    if (rerender && this._lastNormalized) {
      this._renderNormalized();
    }
    return this;
  }

  setCurrency(currency, { rerender = true } = {}) {
    if (!currency) return this;
    this._options.currency = String(currency).toUpperCase();
    if (rerender && this._lastNormalized) {
      this._renderNormalized();
    }
    return this;
  }

  setVisibility({
    showIncome,
    showExpense,
    showNet,
  } = {}, { rerender = true } = {}) {
    if (showIncome !== undefined) this._options.showIncome = !!showIncome;
    if (showExpense !== undefined) this._options.showExpense = !!showExpense;
    if (showNet !== undefined) this._options.showNet = !!showNet;

    if (rerender && this._lastNormalized) {
      this._renderNormalized();
    }
    return this;
  }

  /**
   * 渲染圖表
   * @param {Object} params 見 normalizeLineChartInput
   * @returns {boolean} 是否成功繪製
   */
  render(params) {
    if (this._destroyed) return false;

    this._lastParams = params;

    const normalized = normalizeLineChartInput(params, this._options);
    this._lastNormalized = normalized;

    if (normalized.labels.length === 0) {
      this._destroy();
      return false;
    }

    if (this._options.hideWhenAllZero && seriesAllZero(normalized.data)) {
      this._destroy();
      return false;
    }

    return this._renderNormalized();
  }

  /** 重新渲染上一次正規化後的資料（用於貨幣/顯示切換） */
  _renderNormalized() {
    if (!this._lastNormalized) return false;
    if (!isChartAvailable()) {
      console.warn('[LineChart] Chart.js 尚未載入');
      return false;
    }

    const ChartCtor = getChartCtor();
    if (!ChartCtor) return false;

    if (this._options.autoApplyDefaults && !this._defaultsApplied) {
      applyChartDefaults();
      this._defaultsApplied = true;
    }

    const config = buildLineChartConfig({
      labels: this._lastNormalized.labels,
      data: this._lastNormalized.data,
      currency: this._options.currency,
      options: {
        showIncome: this._options.showIncome,
        showExpense: this._options.showExpense,
        showNet: this._options.showNet,
        fill: this._options.fill,
        tension: this._options.tension,
        animation: this._options.animation,
      },
    });

    if (!config) return false;

    // 若同一 canvas 已有 Chart.js 實例，先銷毀
    if (!this._chart && typeof ChartCtor.getChart === 'function') {
      try {
        const existing = ChartCtor.getChart(this.canvas);
        if (existing && typeof existing.destroy === 'function') {
          existing.destroy();
        }
      } catch {
        // ignore
      }
    }

    destroyChart(this._chart);
    this._chart = new ChartCtor(this.canvas, config);
    return true;
  }

  resize() {
    if (this._chart && typeof this._chart.resize === 'function') {
      try { this._chart.resize(); } catch { /* ignore */ }
    }
    return this;
  }

  update(params, options) {
    if (options) this.setOptions(options);
    return this.render(params);
  }

  _destroy() {
    destroyChart(this._chart);
    this._chart = null;
  }

  destroy() {
    this._destroy();
    this._destroyed = true;
    this._lastParams = null;
    this._lastNormalized = null;
  }
}

/* ---------- 5. 實例快取與便利函式 ---------- */
const instanceCache = new WeakMap();

/**
 * 取得或建立指定 canvas 的 LineChart 實例
 */
export function createLineChart(target, options = {}) {
  const canvas = resolveCanvas(target);
  if (!canvas) return null;

  let instance = instanceCache.get(canvas);
  if (instance) {
    if (options && Object.keys(options).length > 0) {
      instance.setOptions(options);
    }
    return instance;
  }

  try {
    instance = new LineChart(canvas, options);
    instanceCache.set(canvas, instance);
    return instance;
  } catch (err) {
    console.error('[LineChart] 建立失敗:', err);
    return null;
  }
}

/**
 * 一次完成建立/更新並渲染
 * @returns {LineChart|null}
 */
export function renderLineChart(target, params, options = {}) {
  const instance = createLineChart(target, options);
  if (!instance) return null;
  instance.render(params);
  return instance;
}

/**
 * 銷毀指定 canvas 的 LineChart 實例
 */
export function destroyLineChart(target) {
  const canvas = resolveCanvas(target);
  if (!canvas) return false;

  const instance = instanceCache.get(canvas);
  if (instance) {
    instance.destroy();
    instanceCache.delete(canvas);
    return true;
  }

  // 沒有我們建立的實例時，嘗試清理 Chart.js 全域實例
  const ChartCtor = getChartCtor();
  if (ChartCtor && typeof ChartCtor.getChart === 'function') {
    try {
      const existing = ChartCtor.getChart(canvas);
      if (existing && typeof existing.destroy === 'function') {
        existing.destroy();
        return true;
      }
    } catch {
      // ignore
    }
  }

  return false;
}

/* ---------- 6. 掛載到 window ---------- */
if (typeof window !== 'undefined') {
  const api = {
    LineChart,
    createLineChart,
    renderLineChart,
    destroyLineChart,
    resolveCanvas,
    normalizeLineChartInput,
    DEFAULT_LINE_CHART_OPTIONS,
  };

  window.AppCharts = Object.assign(window.AppCharts || {}, api);
  window.AppLineChart = Object.assign(window.AppLineChart || {}, api);
}

/* ---------- 7. 預設匯出 ---------- */
export default {
  LineChart,
  createLineChart,
  renderLineChart,
  destroyLineChart,
  resolveCanvas,
  normalizeLineChartInput,
  DEFAULT_LINE_CHART_OPTIONS,
};
