/* =========================================================
 * src/config/app-config.js — 應用設定與預設值（方案一）
 * ---------------------------------------------------------
 * 職責：
 *   1. 應用識別（名稱、版本、建置時間）
 *   2. 環境偵測（localhost / file / https / dev）
 *   3. localStorage keys 與安全讀寫
 *   4. 資料庫基本設定（與 schema.js 保持一致）
 *   5. 預設幣種、小數位、預設匯率表（1 原幣 = ? HKD）
 *   6. 國家/地區、平台、渠道清單
 *   7. 功能開關（PWA、網購、多貨幣、備份提醒）
 *   8. 路徑（頁面、seed 檔、Service Worker）
 *   9. 驗證上下限
 *  10. 設定與匯率的讀取 / 儲存 / 重置 helper
 *
 * 注意：
 *   - 這是 ES module，需用 <script type="module"> 載入。
 *   - 會安全存取 localStorage；隱私模式或 file:// 下失敗不拋錯。
 *   - 會嘗試掛載 window.AppConfig 方便非 module 的內聯 script 讀取。
 *   - DB_NAME / DB_VERSION 必須與 schema.js、各 HTML 的 openDB 一致。
 * ========================================================= */

/* ---------- 1. 應用識別 ---------- */
export const APP_NAME = '記帳本';
export const APP_NAME_EN = 'Expense Tracker';
export const APP_VERSION = '0.1.0';
export const APP_BUILD = 'local';
export const APP_AUTHOR = '';

/* 邏輯資料格式版本（與 IndexedDB 版本分開） */
export const EXPORT_SCHEMA_VERSION = 1;

/* ---------- 2. 環境偵測 ---------- */
export const ENV = (() => {
  if (typeof window === 'undefined') return 'ssr';

  const protocol = window.location?.protocol || '';
  const hostname = window.location?.hostname || '';
  const port = window.location?.port || '';

  if (protocol === 'file:') return 'file';
  if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]') {
    return 'local';
  }
  if (protocol === 'https:') return 'https';
  if (protocol === 'http:') return 'http';
  return 'unknown';
})();

export const IS_LOCAL = ENV === 'local';
export const IS_FILE = ENV === 'file';
export const IS_DEV = IS_LOCAL || IS_FILE;
export const IS_HTTPS = ENV === 'https';

/* Service Worker 只在 http(s) 與 localhost/https 啟用 */
export const CAN_USE_SERVICE_WORKER =
  ENV === 'local' || ENV === 'https' || ENV === 'http';

/* ---------- 3. localStorage keys ---------- */
export const STORAGE_KEYS = Object.freeze({
  DISPLAY_CURRENCY: 'display_currency',
  BASE_CURRENCY: 'base_currency',
  EXCHANGE_RATES: 'exchange_rates',
  APP_SETTINGS: 'app_settings',
  CURRENCIES_SEED: 'currencies_seed',
  LAST_BACKUP_AT: 'last_backup_at',
  LAST_PAGE: 'last_page',
  THEME: 'theme',
});

/* ---------- 4. 資料庫基本設定 ---------- */
/* 注意：必須與 src/db/schema.js 的 DB_NAME / DB_VERSION 一致 */
export const DB_CONFIG = Object.freeze({
  name: 'expense_tracker_db',
  version: 2,
  coreStores: Object.freeze([
    'transactions',
    'price_observations',
    'products',
    'stores',
  ]),
});

/* ---------- 5. 幣種與預設匯率 ---------- */
export const BASE_CURRENCY = 'HKD';
export const DEFAULT_DISPLAY_CURRENCY = 'HKD';

/* 小數位：2 = 有分/仙；0 = 無小數（JPY、KRW、VND） */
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

/* 預設匯率：1 原幣 = ? HKD（示範用，正式版由 settings.html 或 exchange_rates 管理） */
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

/* 幣種清單（與 data/seed/currencies.json 一致，供下拉選單用） */
export const CURRENCIES = Object.freeze([
  { code: 'HKD', name_zh: '港幣', name_en: 'Hong Kong Dollar', symbol: 'HK$', minor_unit: 2 },
  { code: 'CNY', name_zh: '人民幣', name_en: 'Chinese Yuan', symbol: '¥', minor_unit: 2 },
  { code: 'JPY', name_zh: '日圓', name_en: 'Japanese Yen', symbol: '¥', minor_unit: 0 },
  { code: 'USD', name_zh: '美元', name_en: 'US Dollar', symbol: '$', minor_unit: 2 },
  { code: 'TWD', name_zh: '新台幣', name_en: 'New Taiwan Dollar', symbol: 'NT$', minor_unit: 2 },
  { code: 'KRW', name_zh: '韓元', name_en: 'South Korean Won', symbol: '₩', minor_unit: 0 },
  { code: 'SGD', name_zh: '新加坡元', name_en: 'Singapore Dollar', symbol: 'S$', minor_unit: 2 },
  { code: 'GBP', name_zh: '英鎊', name_en: 'British Pound', symbol: '£', minor_unit: 2 },
  { code: 'EUR', name_zh: '歐元', name_en: 'Euro', symbol: '€', minor_unit: 2 },
  { code: 'THB', name_zh: '泰銖', name_en: 'Thai Baht', symbol: '฿', minor_unit: 2 },
  { code: 'MYR', name_zh: '馬幣', name_en: 'Malaysian Ringgit', symbol: 'RM', minor_unit: 2 },
  { code: 'AUD', name_zh: '澳元', name_en: 'Australian Dollar', symbol: 'A$', minor_unit: 2 },
  { code: 'CAD', name_zh: '加元', name_en: 'Canadian Dollar', symbol: 'C$', minor_unit: 2 },
  { code: 'VND', name_zh: '越南盾', name_en: 'Vietnamese Dong', symbol: '₫', minor_unit: 0 },
  { code: 'IDR', name_zh: '印尼盾', name_en: 'Indonesian Rupiah', symbol: 'Rp', minor_unit: 2 },
  { code: 'PHP', name_zh: '菲律賓披索', name_en: 'Philippine Peso', symbol: '₱', minor_unit: 2 },
  { code: 'INR', name_zh: '印度盧比', name_en: 'Indian Rupee', symbol: '₹', minor_unit: 2 },
  { code: 'CHF', name_zh: '瑞士法郎', name_en: 'Swiss Franc', symbol: 'CHF', minor_unit: 2 },
  { code: 'NZD', name_zh: '紐西蘭元', name_en: 'New Zealand Dollar', symbol: 'NZ$', minor_unit: 2 },
  { code: 'MOP', name_zh: '澳門元', name_en: 'Macanese Pataca', symbol: 'MOP$', minor_unit: 2 },
]);

/* ---------- 6. 國家 / 地區 ---------- */
export const COUNTRIES = Object.freeze([
  { code: 'HK', name_zh: '香港', name_en: 'Hong Kong' },
  { code: 'CN', name_zh: '中國內地', name_en: 'Mainland China' },
  { code: 'JP', name_zh: '日本', name_en: 'Japan' },
  { code: 'TW', name_zh: '台灣', name_en: 'Taiwan' },
  { code: 'US', name_zh: '美國', name_en: 'United States' },
  { code: 'KR', name_zh: '韓國', name_en: 'South Korea' },
  { code: 'SG', name_zh: '新加坡', name_en: 'Singapore' },
  { code: 'GB', name_zh: '英國', name_en: 'United Kingdom' },
  { code: 'EU', name_zh: '歐盟', name_en: 'European Union' },
  { code: 'TH', name_zh: '泰國', name_en: 'Thailand' },
  { code: 'MY', name_zh: '馬來西亞', name_en: 'Malaysia' },
  { code: 'AU', name_zh: '澳洲', name_en: 'Australia' },
  { code: 'CA', name_zh: '加拿大', name_en: 'Canada' },
  { code: 'VN', name_zh: '越南', name_en: 'Vietnam' },
  { code: 'ID', name_zh: '印尼', name_en: 'Indonesia' },
  { code: 'PH', name_zh: '菲律賓', name_en: 'Philippines' },
  { code: 'IN', name_zh: '印度', name_en: 'India' },
  { code: 'MO', name_zh: '澳門', name_en: 'Macau' },
]);

export const DEFAULT_COUNTRY = 'HK';

/* ---------- 7. 渠道 / 平台 ---------- */
export const CHANNELS = Object.freeze([
  { code: 'offline', label: '線下' },
  { code: 'online', label: '網購' },
]);

export const PLATFORMS = Object.freeze([
  { code: 'offline', label: '線下', channel: 'offline' },
  { code: 'taobao', label: '淘寶', channel: 'online' },
  { code: 'tmall', label: '天貓', channel: 'online' },
  { code: 'jd', label: '京東', channel: 'online' },
  { code: 'pdd', label: '拼多多', channel: 'online' },
  { code: 'amazon', label: 'Amazon', channel: 'online' },
  { code: 'shopee', label: 'Shopee', channel: 'online' },
  { code: 'rakuten', label: '樂天', channel: 'online' },
  { code: 'other_online', label: '其他網購', channel: 'online' },
]);

export const PLATFORM_LABEL = Object.freeze(
  PLATFORMS.reduce((acc, p) => {
    acc[p.code] = p.label;
    return acc;
  }, {})
);

/* ---------- 8. 功能開關 ---------- */
export const FEATURES = Object.freeze({
  multiCurrency: true,
  onlineShopping: true,
  priceComparison: true,
  pwa: true,
  offlineCache: true,
  autoRateLookup: false,      // 方案一不接外部匯率 API
  autoBackupReminder: true,
  csvExport: true,
  softDelete: true,
  darkMode: false,            // 預留
  sharedLedger: false,        // 方案二才啟用
});

/* ---------- 9. 路徑 ---------- */
export const PATHS = Object.freeze({
  pages: Object.freeze({
    dashboard: './index.html',
    transactions: './transactions.html',
    prices: './prices.html',
    compare: './compare.html',
    settings: './settings.html',
  }),
  seeds: Object.freeze({
    currencies: './data/seed/currencies.json',
    defaultSettings: './data/seed/default-settings.json',
    exchangeRates: './data/seed/exchange_rates.json',
  }),
  serviceWorker: './service-worker.js',
  manifest: './manifest.webmanifest',
  css: Object.freeze({
    base: './assets/css/base.css',
    layout: './assets/css/layout.css',
    components: './assets/css/components.css',
    charts: './assets/css/charts.css',
  }),
  icons: Object.freeze({
    icon192: './assets/icons/icon-192.png',
    icon512: './assets/icons/icon-512.png',
  }),
});

/* ---------- 10. 驗證上下限 ---------- */
export const LIMITS = Object.freeze({
  maxAmountMinor: 999_999_999_999,
  minYear: 2000,
  maxYear: 2100,
  maxNoteLength: 500,
  maxProductNameLength: 120,
  maxStoreNameLength: 120,
  maxSpecLength: 80,
  maxUnitLength: 40,
  maxOrderIdLength: 100,
  maxUrlLength: 2048,
  defaultRecentDays: 3650,
  rateMin: 0.000001,
  rateMax: 1_000_000,
});

/* ---------- 11. 匯率與設定讀寫 ---------- */

/* 安全讀取 localStorage */
function safeGet(key, fallback = null) {
  try {
    if (typeof localStorage === 'undefined') return fallback;
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : raw;
  } catch {
    return fallback;
  }
}

/* 安全寫入 localStorage */
function safeSet(key, value) {
  try {
    if (typeof localStorage === 'undefined') return false;
    localStorage.setItem(key, String(value));
    return true;
  } catch {
    return false;
  }
}

/* 安全移除 */
function safeRemove(key) {
  try {
    if (typeof localStorage === 'undefined') return false;
    localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

/* 安全 JSON parse */
function safeParse(raw, fallback = null) {
  if (raw === null || raw === undefined || raw === '') return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

/* 深層合併（用於設定檔） */
export function deepMerge(base, override) {
  if (Array.isArray(base)) return override !== undefined ? override : base;
  if (base === null || typeof base !== 'object') {
    return override !== undefined ? override : base;
  }
  const out = { ...base };
  if (override && typeof override === 'object') {
    for (const key of Object.keys(override)) {
      out[key] = deepMerge(base[key], override[key]);
    }
  }
  return out;
}

/* 預設應用設定（與 default-settings.json 的核心欄位一致，作為 fetch 失敗時的 fallback） */
export const DEFAULT_SETTINGS = Object.freeze({
  schema_version: EXPORT_SCHEMA_VERSION,
  currency: {
    base_currency: BASE_CURRENCY,
    display_currency: DEFAULT_DISPLAY_CURRENCY,
    display_currency_mode: 'transaction_date',
    auto_rate_lookup: FEATURES.autoRateLookup,
    rate_fallback: 'latest_available',
  },
  locale: {
    language: 'zh-Hant',
    region: 'HK',
    date_format: 'YYYY-MM-DD',
    month_format: 'YYYY-MM',
    first_day_of_week: 1,
    timezone: 'Asia/Hong_Kong',
  },
  transaction: {
    default_type: 'expense',
    default_channel: 'offline',
    default_platform: 'offline',
    default_currency: BASE_CURRENCY,
    require_store: true,
    require_product_for_online: false,
    allow_zero_amount: false,
    allow_future_date: false,
    recent_days_limit: LIMITS.defaultRecentDays,
    shipping_included_in_base: false,
    show_calc_hint: true,
    quantity_default: 1,
  },
  price: {
    default_currency: BASE_CURRENCY,
    require_spec: false,
    require_unit: false,
    require_country: true,
    normalize_product_name: true,
    compare_baseline: 'lowest',
    period_aggregation: 'year',
    show_original_price_in_period: false,
  },
  dashboard: {
    default_view: 'month',
    default_month: 'current',
    default_year: 'current',
    show_income_line: true,
    show_expense_line: true,
    show_net_line: true,
    chart_fill: true,
    chart_tension: 0.3,
    chart_animation: true,
  },
  ui: {
    theme: 'light',
    compact_table: false,
    sticky_table_header: true,
    toast_duration_ms: 2200,
    confirm_before_delete: true,
    form_collapsible: true,
  },
  data: {
    export_format: 'json',
    export_pretty: true,
    include_deleted: true,
    include_soft_deleted_in_stats: false,
    auto_backup_reminder_days: 14,
  },
  pwa: {
    install_prompt_enabled: true,
    offline_mode: FEATURES.offlineCache,
    update_notification: true,
  },
  exchange_rates: {
    source: 'manual',
    auto_update: false,
    rate_direction: 'quote_to_base',
  },
});

/* 讀取 localStorage 中的 app_settings，與 DEFAULT_SETTINGS 深層合併 */
export function getSettings() {
  const stored = safeParse(safeGet(STORAGE_KEYS.APP_SETTINGS), null);
  return deepMerge(DEFAULT_SETTINGS, stored || {});
}

/* 儲存 app_settings（局部更新會與目前設定合併） */
export function saveSettings(patch = {}) {
  const current = getSettings();
  const merged = deepMerge(current, patch);
  safeSet(STORAGE_KEYS.APP_SETTINGS, JSON.stringify(merged));
  return merged;
}

/* 重置 app_settings 為預設 */
export function resetSettings() {
  safeRemove(STORAGE_KEYS.APP_SETTINGS);
  return getSettings();
}

/* 取得目前顯示幣（localStorage 單獨 key 優先，其次 app_settings，其次預設） */
export function getDisplayCurrency() {
  const direct = safeGet(STORAGE_KEYS.DISPLAY_CURRENCY);
  if (direct && MINOR_UNITS[direct] !== undefined) return direct;

  const settings = getSettings();
  const fromSettings = settings?.currency?.display_currency;
  if (fromSettings && MINOR_UNITS[fromSettings] !== undefined) return fromSettings;

  return DEFAULT_DISPLAY_CURRENCY;
}

/* 設定顯示幣 */
export function setDisplayCurrency(code) {
  if (!code || MINOR_UNITS[code] === undefined) return false;
  safeSet(STORAGE_KEYS.DISPLAY_CURRENCY, code);
  saveSettings({ currency: { display_currency: code } });
  return true;
}

/* 取得基準幣 */
export function getBaseCurrency() {
  const direct = safeGet(STORAGE_KEYS.BASE_CURRENCY);
  if (direct && MINOR_UNITS[direct] !== undefined) return direct;
  const settings = getSettings();
  return settings?.currency?.base_currency || BASE_CURRENCY;
}

/* ---------- 匯率讀寫 ---------- */

/**
 * 取得匯率表（1 quote_currency = ? HKD）
 * 優先順序：
 *   1. localStorage exchange_rates（支援兩種格式：{HKD:1,...} 或 {rates:{...}}）
 *   2. DEFAULT_RATES_TO_HKD
 */
export function getRatesToHKD() {
  const raw = safeGet(STORAGE_KEYS.EXCHANGE_RATES);
  const parsed = safeParse(raw, null);

  if (parsed && typeof parsed === 'object') {
    // 格式 A：{ HKD: 1, CNY: 1.08, ... }
    if (typeof parsed.CNY === 'number' || typeof parsed.HKD === 'number') {
      return { ...DEFAULT_RATES_TO_HKD, ...parsed };
    }

    // 格式 B：{ rates: { HKD: 1, CNY: 1.08, ... } }（settings.html 可能用）
    if (parsed.rates && typeof parsed.rates === 'object') {
      return { ...DEFAULT_RATES_TO_HKD, ...parsed.rates };
    }

    // 格式 C：{ rates: [{ quote_currency, rate }, ...] }
    if (Array.isArray(parsed.rates)) {
      const out = { ...DEFAULT_RATES_TO_HKD };
      for (const item of parsed.rates) {
        if (item && item.quote_currency && Number.isFinite(item.rate)) {
          out[item.quote_currency] = item.rate;
        }
      }
      return out;
    }
  }

  return { ...DEFAULT_RATES_TO_HKD };
}

/* 儲存匯率表（格式 A：{ HKD: 1, CNY: 1.08, ... }） */
export function saveRatesToHKD(rates) {
  if (!rates || typeof rates !== 'object') return false;
  const clean = {};
  for (const [code, rate] of Object.entries(rates)) {
    if (MINOR_UNITS[code] === undefined) continue;
    if (!Number.isFinite(rate) || rate <= 0) continue;
    clean[code] = rate;
  }
  clean[BASE_CURRENCY] = 1;
  return safeSet(STORAGE_KEYS.EXCHANGE_RATES, JSON.stringify(clean));
}

/* 重置匯率表為預設 */
export function resetRatesToHKD() {
  safeRemove(STORAGE_KEYS.EXCHANGE_RATES);
  return { ...DEFAULT_RATES_TO_HKD };
}

/* 取得單一幣種對 HKD 匯率；找不到回傳 1（HKD）或 fallback */
export function getRateToHKD(currency, fallback = 1) {
  if (!currency) return fallback;
  if (currency === BASE_CURRENCY) return 1;
  const rates = getRatesToHKD();
  const r = rates[currency];
  return Number.isFinite(r) && r > 0 ? r : fallback;
}

/* 幣種小數位；未知幣種回傳 2 */
export function getMinorUnit(currency) {
  if (!currency) return 2;
  return MINOR_UNITS[currency] !== undefined ? MINOR_UNITS[currency] : 2;
}

/* 幣種元資料 */
export function getCurrencyMeta(code) {
  return CURRENCIES.find((c) => c.code === code) || null;
}

/* 國家元資料 */
export function getCountryMeta(code) {
  return COUNTRIES.find((c) => c.code === code) || null;
}

/* 平台標籤 */
export function getPlatformLabel(code) {
  return PLATFORM_LABEL[code] || code || '—';
}

/* ---------- 備份時間 ---------- */
export function getLastBackupAt() {
  return safeGet(STORAGE_KEYS.LAST_BACKUP_AT) || null;
}

export function setLastBackupAt(isoString = new Date().toISOString()) {
  return safeSet(STORAGE_KEYS.LAST_BACKUP_AT, isoString);
}

/* ---------- 除錯 / 匯出設定快照 ---------- */
export function getConfigSnapshot() {
  return {
    app: {
      name: APP_NAME,
      version: APP_VERSION,
      build: APP_BUILD,
      env: ENV,
      isDev: IS_DEV,
    },
    db: DB_CONFIG,
    currency: {
      base: getBaseCurrency(),
      display: getDisplayCurrency(),
      rates: getRatesToHKD(),
    },
    features: FEATURES,
    paths: PATHS,
    limits: LIMITS,
  };
}

/* ---------- 掛載到 window（給非 module 的內聯 script 用） ---------- */
if (typeof window !== 'undefined') {
  window.AppConfig = Object.assign(window.AppConfig || {}, {
    APP_NAME,
    APP_VERSION,
    ENV,
    IS_DEV,
    DB_CONFIG,
    BASE_CURRENCY,
    DEFAULT_DISPLAY_CURRENCY,
    MINOR_UNITS,
    DEFAULT_RATES_TO_HKD,
    CURRENCIES,
    COUNTRIES,
    PLATFORMS,
    PLATFORM_LABEL,
    FEATURES,
    PATHS,
    LIMITS,
    DEFAULT_SETTINGS,
    getSettings,
    saveSettings,
    resetSettings,
    getDisplayCurrency,
    setDisplayCurrency,
    getBaseCurrency,
    getRatesToHKD,
    saveRatesToHKD,
    resetRatesToHKD,
    getRateToHKD,
    getMinorUnit,
    getCurrencyMeta,
    getCountryMeta,
    getPlatformLabel,
    getLastBackupAt,
    setLastBackupAt,
    getConfigSnapshot,
  });
}

/* ---------- 預設匯出 ---------- */
export default {
  APP_NAME,
  APP_VERSION,
  ENV,
  IS_DEV,
  DB_CONFIG,
  STORAGE_KEYS,
  BASE_CURRENCY,
  DEFAULT_DISPLAY_CURRENCY,
  MINOR_UNITS,
  DEFAULT_RATES_TO_HKD,
  CURRENCIES,
  COUNTRIES,
  PLATFORMS,
  PLATFORM_LABEL,
  FEATURES,
  PATHS,
  LIMITS,
  DEFAULT_SETTINGS,
  deepMerge,
  getSettings,
  saveSettings,
  resetSettings,
  getDisplayCurrency,
  setDisplayCurrency,
  getBaseCurrency,
  getRatesToHKD,
  saveRatesToHKD,
  resetRatesToHKD,
  getRateToHKD,
  getMinorUnit,
  getCurrencyMeta,
  getCountryMeta,
  getPlatformLabel,
  getLastBackupAt,
  setLastBackupAt,
  getConfigSnapshot,
};
