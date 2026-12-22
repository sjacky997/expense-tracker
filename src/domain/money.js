/* =========================================================
 * src/domain/money.js — 金額與匯率換算（方案一）
 * ---------------------------------------------------------
 * 設計原則：
 *   1. 金額一律用「整數最小貨幣單位」儲存與運算
 *        HKD / CNY / USD ...：minor_unit = 2，199.00 → 19900（分）
 *        JPY / KRW / VND ...：minor_unit = 0，1500 → 1500（日圓）
 *   2. 匯率方向統一：1 原幣 = rate HKD（quote_to_base）
 *   3. 原幣金額、匯率、HKD 折算金額三者分開，不互相覆寫
 *   4. 純函式為主，方便測試與各頁 / service 重用
 *
 * 與其他模組的關係：
 *   - app-config.js：提供 DEFAULT_RATES_TO_HKD、MINOR_UNITS、LIMITS
 *   - constants.js：提供幣種代碼、符號、名稱
 *   - 本檔不 import 其他模組，內建與兩者一致的預設值，
 *     並允許呼叫端傳入自訂 rates / minorUnits（避免循環依賴）
 *
 * 注意：
 *   - 這是 ES module，需用 <script type="module"> 載入。
 *   - 已同時掛載 window.AppMoney，方便自包含 HTML 的內聯 script 使用。
 * ========================================================= */

/* ---------- 預設常數（與 constants.js / app-config.js 對齊） ---------- */
export const BASE_CURRENCY = 'HKD';
export const DEFAULT_DISPLAY_CURRENCY = 'HKD';

export const MINOR_UNITS = Object.freeze({
  HKD: 2,
  CNY: 2,
  JPY: 0,
  USD: 2,
  TWD: 2,
  KRW: 0,
  SGD: 2,
  GBP: 2,
  EUR: 2,
  THB: 2,
  MYR: 2,
  AUD: 2,
  CAD: 2,
  VND: 0,
  IDR: 2,
  PHP: 2,
  INR: 2,
  CHF: 2,
  NZD: 2,
  MOP: 2,
});

/* 示範用固定匯率：1 原幣 = ? HKD */
export const DEFAULT_RATES_TO_HKD = Object.freeze({
  HKD: 1,
  CNY: 1.08,
  JPY: 0.052,
  USD: 7.8,
  TWD: 0.24,
  KRW: 0.0058,
  SGD: 5.8,
  GBP: 9.9,
  EUR: 8.4,
  THB: 0.22,
  MYR: 1.7,
  AUD: 5.1,
  CAD: 5.7,
  VND: 0.00031,
  IDR: 0.00048,
  PHP: 0.135,
  INR: 0.093,
  CHF: 8.9,
  NZD: 4.7,
  MOP: 0.97,
});

export const ZERO_DECIMAL_CURRENCIES = Object.freeze(['JPY', 'KRW', 'VND']);

export const CURRENCY_SYMBOL = Object.freeze({
  HKD: 'HK$',
  CNY: '¥',
  JPY: '¥',
  USD: '$',
  TWD: 'NT$',
  KRW: '₩',
  SGD: 'S$',
  GBP: '£',
  EUR: '€',
  THB: '฿',
  MYR: 'RM',
  AUD: 'A$',
  CAD: 'C$',
  VND: '₫',
  IDR: 'Rp',
  PHP: '₱',
  INR: '₹',
  CHF: 'CHF',
  NZD: 'NZ$',
  MOP: 'MOP$',
});

export const MONEY_LIMITS = Object.freeze({
  maxAmountMinor: 999_999_999_999,
  rateMin: 0.000001,
  rateMax: 1_000_000,
});

/* ---------- 1. 幣種小數位 ---------- */

/**
 * 取得幣種最小單位倍率：
 *   minor_unit = 2 → 100（1 主單位 = 100 分）
 *   minor_unit = 0 → 1（無小數）
 * @param {string} currency
 * @param {Object} [minorUnits]
 * @returns {number} 10^minor_unit，或 1 / 100
 */
export function getMinorFactor(currency, minorUnits = MINOR_UNITS) {
  if (!currency) return 100;
  const unit = minorUnits[currency];
  if (unit === undefined) return 100;
  return unit === 0 ? 1 : Math.pow(10, unit);
}

/**
 * 取得幣種小數位數：2 或 0（或自訂）
 */
export function getMinorUnit(currency, minorUnits = MINOR_UNITS) {
  if (!currency) return 2;
  const unit = minorUnits[currency];
  return unit === undefined ? 2 : unit;
}

export function isZeroDecimalCurrency(currency, minorUnits = MINOR_UNITS) {
  return getMinorUnit(currency, minorUnits) === 0;
}

/**
 * 判斷幣種是否已知
 */
export function isKnownCurrency(currency, minorUnits = MINOR_UNITS) {
  return typeof currency === 'string' && Object.prototype.hasOwnProperty.call(minorUnits, currency);
}

/* ---------- 2. 主單位 ↔ 最小單位 ---------- */

/**
 * 主單位金額（例如 199.00）→ 最小單位整數（19900）
 * 會四捨五入到最接近的整數最小單位。
 * @param {number|string} amountMajor
 * @param {string} currency
 * @param {Object} [minorUnits]
 * @returns {number}
 */
export function toMinor(amountMajor, currency, minorUnits = MINOR_UNITS) {
  const n = typeof amountMajor === 'number'
    ? amountMajor
    : parseFloat(String(amountMajor ?? '').replace(/,/g, ''));

  if (!Number.isFinite(n)) return 0;
  const factor = getMinorFactor(currency, minorUnits);
  return Math.round(n * factor);
}

/**
 * 最小單位整數 → 主單位金額（數值）
 * 例如 19900 → 199
 * @param {number} amountMinor
 * @param {string} currency
 * @param {Object} [minorUnits]
 * @returns {number}
 */
export function fromMinor(amountMinor, currency, minorUnits = MINOR_UNITS) {
  const n = Number(amountMinor);
  if (!Number.isFinite(n)) return 0;
  const factor = getMinorFactor(currency, minorUnits);
  return n / factor;
}

/**
 * 解析使用者輸入的金額字串 → 最小單位整數
 * 支援：
 *   "1,234.56" → 123456
 *   "¥199" → 19900（currency=CNY）
 *   "1500" → 1500（currency=JPY）
 * 非法輸入回傳 null，讓表單可以提示錯誤。
 * @param {string|number} input
 * @param {string} currency
 * @param {Object} [minorUnits]
 * @returns {number|null}
 */
export function parseAmountToMinor(input, currency, minorUnits = MINOR_UNITS) {
  if (input === null || input === undefined) return null;
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) return null;
    return toMinor(input, currency, minorUnits);
  }

  let s = String(input).trim();
  if (!s) return null;

  // 移除貨幣符號與空白
  s = s.replace(/[HK$¥€£₩฿₫₹₱RpRMNTUSNZMOPAUDCADCHF,，\s]/gi, '');

  // 只允許數字、小數點、負號
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;

  const n = parseFloat(s);
  if (!Number.isFinite(n)) return null;
  return toMinor(n, currency, minorUnits);
}

/* ---------- 3. 驗證與範圍 ---------- */

/**
 * 是否為有效的最小單位整數（非負）
 */
export function isValidMinor(value, options = {}) {
  const { allowNegative = false, max = MONEY_LIMITS.maxAmountMinor } = options;
  if (!Number.isInteger(value)) return false;
  if (!allowNegative && value < 0) return false;
  if (Math.abs(value) > max) return false;
  return true;
}

/**
 * 檢查是否安全整數（避免超過 Number.MAX_SAFE_INTEGER）
 */
export function isSafeMinor(value) {
  return Number.isSafeInteger(value);
}

/**
 * 將數值限制在安全整數範圍內；非法時回傳 fallback（預設 0）
 */
export function clampMinor(value, options = {}) {
  const { min = 0, max = MONEY_LIMITS.maxAmountMinor, fallback = 0 } = options;
  if (!Number.isFinite(value)) return fallback;
  const rounded = Math.round(value);
  if (rounded < min) return min;
  if (rounded > max) return max;
  return rounded;
}

/* ---------- 4. 匯率與折算 ---------- */

/**
 * 取得 1 單位 fromCurrency = ? toCurrency 的匯率
 * rates 方向：1 quote = rates[quote] HKD
 * 例如 rates = { HKD: 1, CNY: 1.08, JPY: 0.052 }
 *   getCrossRate('CNY', 'JPY', rates)
 *   = (1 CNY → 1.08 HKD) / (1 JPY → 0.052 HKD)
 *   = 20.769...（1 CNY = 20.77 JPY）
 *
 * @param {string} fromCurrency
 * @param {string} toCurrency
 * @param {Object} [rates] 1 原幣 = ? HKD
 * @returns {number|null} 找不到時回傳 null
 */
export function getCrossRate(fromCurrency, toCurrency, rates = DEFAULT_RATES_TO_HKD) {
  if (!fromCurrency || !toCurrency) return null;
  if (fromCurrency === toCurrency) return 1;

  const fromToBase = rates[fromCurrency];
  const toToBase = rates[toCurrency];

  if (!Number.isFinite(fromToBase) || fromToBase <= 0) return null;
  if (!Number.isFinite(toToBase) || toToBase <= 0) return null;

  const cross = fromToBase / toToBase;
  return Number.isFinite(cross) && cross > 0 ? cross : null;
}

/**
 * 取得 1 原幣 = ? HKD 的匯率
 * 找不到時回傳 fallbackRate（預設 1）
 */
export function getRateToHKD(currency, rates = DEFAULT_RATES_TO_HKD, fallbackRate = 1) {
  if (!currency) return fallbackRate;
  if (currency === BASE_CURRENCY) return 1;
  const r = rates[currency];
  return Number.isFinite(r) && r > 0 ? r : fallbackRate;
}

/**
 * 原幣最小單位 → 基準幣（HKD）最小單位
 * 例：CNY 199.00（19900 分），rate=1.08 → HKD 214.92（21492 分）
 *
 * @param {number} originalMinor 原幣最小單位
 * @param {string} originalCurrency 原幣代碼
 * @param {number|Object} [rateOrRates]
 *        可以是單一數字（1 原幣 = ? HKD），
 *        或 rates 表（1 原幣 = rates[currency] HKD）
 * @param {Object} [options]
 * @param {Object} [options.minorUnits]
 * @param {string} [options.baseCurrency='HKD']
 * @returns {number} 基準幣最小單位（整數）
 */
export function convertToBaseMinor(
  originalMinor,
  originalCurrency,
  rateOrRates = DEFAULT_RATES_TO_HKD,
  options = {}
) {
  const { minorUnits = MINOR_UNITS, baseCurrency = BASE_CURRENCY } = options;

  const origMinor = Number(originalMinor);
  if (!Number.isFinite(origMinor)) return 0;

  let rate;
  if (typeof rateOrRates === 'number') {
    rate = rateOrRates;
  } else {
    rate = getRateToHKD(originalCurrency, rateOrRates || DEFAULT_RATES_TO_HKD, 1);
  }

  if (!Number.isFinite(rate) || rate <= 0) rate = 1;

  // 若原幣等於基準幣，直接回傳（避免不必要浮點運算）
  if (originalCurrency === baseCurrency) {
    return Math.round(origMinor);
  }

  const origMajor = fromMinor(origMinor, originalCurrency, minorUnits);
  const baseMajor = origMajor * rate;
  // 基準幣目前為 HKD，minor_unit = 2；若未來改基準幣，這裡要依 baseCurrency 小數位
  const baseFactor = getMinorFactor(baseCurrency, minorUnits);
  return Math.round(baseMajor * baseFactor);
}

/**
 * 基準幣（HKD）最小單位 → 顯示幣最小單位
 * 例：HKD 214.92（21492 分），顯示幣 CNY（1 CNY = 1.08 HKD）→ CNY 199.00（19900 分）
 *
 * @param {number} baseMinor 基準幣最小單位
 * @param {string} displayCurrency 顯示幣
 * @param {Object} [rates] 1 原幣 = ? HKD
 * @param {Object} [options]
 * @param {Object} [options.minorUnits]
 * @param {string} [options.baseCurrency='HKD']
 * @returns {number} 顯示幣最小單位（整數）
 */
export function convertBaseToDisplayMinor(
  baseMinor,
  displayCurrency,
  rates = DEFAULT_RATES_TO_HKD,
  options = {}
) {
  const { minorUnits = MINOR_UNITS, baseCurrency = BASE_CURRENCY } = options;

  const bMinor = Number(baseMinor);
  if (!Number.isFinite(bMinor)) return 0;

  if (!displayCurrency || displayCurrency === baseCurrency) {
    return Math.round(bMinor);
  }

  const rate = getRateToHKD(displayCurrency, rates || DEFAULT_RATES_TO_HKD, 1);
  if (!Number.isFinite(rate) || rate <= 0) return Math.round(bMinor);

  const baseFactor = getMinorFactor(baseCurrency, minorUnits);
  const baseMajor = bMinor / baseFactor;

  const displayMajor = baseMajor / rate; // 1 display = rate HKD
  const displayFactor = getMinorFactor(displayCurrency, minorUnits);
  return Math.round(displayMajor * displayFactor);
}

/**
 * 任意幣種之間的最小單位換算
 * 例：CNY 199.00 → JPY
 */
export function convertMinor(
  amountMinor,
  fromCurrency,
  toCurrency,
  options = {}
) {
  const {
    rates = DEFAULT_RATES_TO_HKD,
    minorUnits = MINOR_UNITS,
    baseCurrency = BASE_CURRENCY,
  } = options;

  if (!fromCurrency || !toCurrency) return 0;
  if (fromCurrency === toCurrency) return Math.round(Number(amountMinor) || 0);

  // 先轉基準幣，再轉目標幣
  const baseMinor = convertToBaseMinor(amountMinor, fromCurrency, rates, {
    minorUnits, baseCurrency,
  });
  return convertBaseToDisplayMinor(baseMinor, toCurrency, rates, {
    minorUnits, baseCurrency,
  });
}

/**
 * 給 Dashboard / 交易列表用：
 * 交易已有 base_amount_minor（HKD 分），依顯示幣折算
 */
export function toDisplayMinor(transaction, displayCurrency, options = {}) {
  if (!transaction) return 0;
  const baseMinor = Number(transaction.base_amount_minor || 0);
  if (!displayCurrency || displayCurrency === BASE_CURRENCY) {
    return Math.round(baseMinor);
  }
  return convertBaseToDisplayMinor(baseMinor, displayCurrency, options.rates, options);
}

/* ---------- 5. 格式化 ---------- */

const CURRENCY_LOCALE = 'zh-HK';

/**
 * 格式化最小單位金額
 * 例：fmtMoney(19900, 'CNY') → "CN¥199.00" 或 "¥199.00"
 *     fmtMoney(1500, 'JPY')  → "JP¥1,500"
 *
 * @param {number} amountMinor
 * @param {string} [currency='HKD']
 * @param {Object} [options]
 * @param {Object} [options.minorUnits]
 * @param {number} [options.minimumFractionDigits] 不指定則依幣種
 * @param {number} [options.maximumFractionDigits] 不指定則依幣種
 * @param {boolean} [options.showSymbol=true] 是否顯示貨幣符號（Intl 樣式）
 * @param {string} [options.locale='zh-HK']
 * @returns {string}
 */
export function formatMoney(amountMinor, currency = BASE_CURRENCY, options = {}) {
  const {
    minorUnits = MINOR_UNITS,
    minimumFractionDigits,
    maximumFractionDigits,
    showSymbol = true,
    locale = CURRENCY_LOCALE,
  } = options;

  const unit = getMinorUnit(currency, minorUnits);
  const digits = unit === 0 ? 0 : unit;
  const value = fromMinor(amountMinor, currency, minorUnits);

  const minD = minimumFractionDigits !== undefined ? minimumFractionDigits : digits;
  const maxD = maximumFractionDigits !== undefined ? maximumFractionDigits : digits;

  try {
    if (showSymbol) {
      return new Intl.NumberFormat(locale, {
        style: 'currency',
        currency,
        minimumFractionDigits: minD,
        maximumFractionDigits: maxD,
      }).format(value);
    }
    return new Intl.NumberFormat(locale, {
      minimumFractionDigits: minD,
      maximumFractionDigits: maxD,
    }).format(value);
  } catch {
    const symbol = CURRENCY_SYMBOL[currency] || `${currency} `;
    const num = value.toLocaleString('en-US', {
      minimumFractionDigits: minD,
      maximumFractionDigits: maxD,
    });
    return showSymbol ? `${symbol}${num}` : num;
  }
}

/** 別名，與現有頁面一致 */
export const fmtMoney = formatMoney;

/**
 * 格式化帶正負號的金額
 * 0 → "—"
 */
export function formatSignedMoney(amountMinor, currency = BASE_CURRENCY, options = {}) {
  const n = Number(amountMinor || 0);
  if (n === 0) return '—';
  const s = formatMoney(Math.abs(n), currency, options);
  return (n > 0 ? '+' : '−') + s;
}

/**
 * 格式化百分比，例如 12.34 → "12.3%"
 */
export function formatPercent(value, digits = 1) {
  if (!Number.isFinite(value)) return '—';
  return `${value.toFixed(digits)}%`;
}

/* ---------- 6. 運算輔助 ---------- */

/**
 * 加總多筆最小單位金額
 */
export function sumMinor(values) {
  let total = 0;
  for (const v of values || []) {
    const n = Number(v);
    if (Number.isFinite(n)) total += n;
  }
  return total;
}

/**
 * 依欄位加總（例如 transactions 陣列的 base_amount_minor）
 */
export function sumBy(items, getter) {
  let total = 0;
  for (const item of items || []) {
    const v = typeof getter === 'function' ? getter(item) : item?.[getter];
    const n = Number(v);
    if (Number.isFinite(n)) total += n;
  }
  return total;
}

/**
 * 計算兩金額的差額（a - b）
 */
export function diffMinor(a, b) {
  return Math.round(Number(a || 0)) - Math.round(Number(b || 0));
}

/**
 * 計算差異百分比：(a - b) / |b| * 100
 * b = 0 時回傳 null（無法計算）
 */
export function percentDiff(a, b) {
  const na = Number(a);
  const nb = Number(b);
  if (!Number.isFinite(na) || !Number.isFinite(nb)) return null;
  if (nb === 0) return null;
  return ((na - nb) / Math.abs(nb)) * 100;
}

/**
 * 依比例拆分金額，保證總和等於原金額（處理餘數分配）
 * 例：splitMinor(100, [1,1,1]) → [34,33,33]
 * 常用於分攤費用或按比例分配折扣。
 * @param {number} totalMinor
 * @param {number[]} weights
 * @returns {number[]}
 */
export function splitMinor(totalMinor, weights) {
  const total = Math.round(Number(totalMinor) || 0);
  const arr = Array.isArray(weights) ? weights.map(w => Number(w) || 0) : [];
  if (arr.length === 0) return [];

  const sumW = arr.reduce((s, w) => s + w, 0);
  if (sumW <= 0) {
    // 平均分配
    const base = Math.trunc(total / arr.length);
    const rem = total - base * arr.length;
    return arr.map((_, i) => base + (i < rem ? 1 : 0));
  }

  const sign = total < 0 ? -1 : 1;
  const absTotal = Math.abs(total);

  const parts = arr.map(w => Math.floor((absTotal * w) / sumW));
  let used = parts.reduce((s, v) => s + v, 0);
  let rem = absTotal - used;

  // 餘數按小數部分大小分配
  const remainders = arr.map((w, i) => ({
    i,
    frac: (absTotal * w) / sumW - parts[i],
  })).sort((a, b) => b.frac - a.frac);

  for (let k = 0; k < rem; k++) {
    const target = remainders[k % remainders.length];
    parts[target.i] += 1;
  }

  return parts.map(p => p * sign);
}

/* ---------- 7. 交易 / 物價折算 helper ---------- */

/**
 * 建立交易或物價的金額三層資料：
 *   original_currency / original_amount_minor
 *   exchange_rate / exchange_rate_date
 *   base_currency / base_amount_minor
 *
 * @param {Object} params
 * @param {number} params.originalMinor
 * @param {string} params.originalCurrency
 * @param {number} [params.exchangeRate] 未提供則從 rates 取
 * @param {Object} [params.rates]
 * @param {string} [params.rateDate]
 * @param {string} [params.baseCurrency]
 * @param {Object} [params.minorUnits]
 */
export function buildMoneyFields(params) {
  const {
    originalMinor,
    originalCurrency,
    exchangeRate,
    rates = DEFAULT_RATES_TO_HKD,
    rateDate,
    baseCurrency = BASE_CURRENCY,
    minorUnits = MINOR_UNITS,
  } = params || {};

  const rate = Number.isFinite(exchangeRate) && exchangeRate > 0
    ? exchangeRate
    : getRateToHKD(originalCurrency, rates, 1);

  const baseMinor = convertToBaseMinor(
    originalMinor,
    originalCurrency,
    rate,
    { minorUnits, baseCurrency }
  );

  return {
    original_currency: originalCurrency || baseCurrency,
    original_amount_minor: Math.round(Number(originalMinor) || 0),
    exchange_rate: rate,
    exchange_rate_date: rateDate || '',
    base_currency: baseCurrency,
    base_amount_minor: baseMinor,
  };
}

/* ---------- 8. 掛載到 window ---------- */
if (typeof window !== 'undefined') {
  window.AppMoney = Object.assign(window.AppMoney || {}, {
    BASE_CURRENCY,
    DEFAULT_DISPLAY_CURRENCY,
    MINOR_UNITS,
    DEFAULT_RATES_TO_HKD,
    ZERO_DECIMAL_CURRENCIES,
    CURRENCY_SYMBOL,
    MONEY_LIMITS,

    getMinorFactor,
    getMinorUnit,
    isZeroDecimalCurrency,
    isKnownCurrency,

    toMinor,
    fromMinor,
    parseAmountToMinor,

    isValidMinor,
    isSafeMinor,
    clampMinor,

    getCrossRate,
    getRateToHKD,
    convertToBaseMinor,
    convertBaseToDisplayMinor,
    convertMinor,
    toDisplayMinor,

    formatMoney,
    fmtMoney,
    formatSignedMoney,
    formatPercent,

    sumMinor,
    sumBy,
    diffMinor,
    percentDiff,
    splitMinor,
    buildMoneyFields,
  });
}

/* ---------- 9. 預設匯出 ---------- */
export default {
  BASE_CURRENCY,
  DEFAULT_DISPLAY_CURRENCY,
  MINOR_UNITS,
  DEFAULT_RATES_TO_HKD,
  ZERO_DECIMAL_CURRENCIES,
  CURRENCY_SYMBOL,
  MONEY_LIMITS,

  getMinorFactor,
  getMinorUnit,
  isZeroDecimalCurrency,
  isKnownCurrency,

  toMinor,
  fromMinor,
  parseAmountToMinor,

  isValidMinor,
  isSafeMinor,
  clampMinor,

  getCrossRate,
  getRateToHKD,
  convertToBaseMinor,
  convertBaseToDisplayMinor,
  convertMinor,
  toDisplayMinor,

  formatMoney,
  fmtMoney,
  formatSignedMoney,
  formatPercent,

  sumMinor,
  sumBy,
  diffMinor,
  percentDiff,
  splitMinor,
  buildMoneyFields,
};
