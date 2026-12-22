/* =========================================================
 * src/config/constants.js — 領域常數與枚舉（方案一）
 * ---------------------------------------------------------
 * 職責：
 *   1. 資料庫 / 匯出格式版本常數（與 schema.js 同步）
 *   2. 交易類型、渠道、平台枚舉與標籤
 *   3. 比較維度、基準、時期聚合枚舉
 *   4. Dashboard 視圖、顯示幣模式、匯率來源 / 回退枚舉
 *   5. 幣種代碼、小數位、符號、中文名
 *   6. 國家 / 地區代碼與中文名
 *   7. 頁面鍵、導航項目、頁面別名
 *   8. 自訂事件名稱、錯誤碼
 *   9. 驗證用正則、日期格式
 *  10. 圖表顏色、匯出格式、排序與刪除篩選枚舉
 *  11. 對應的查詢 helper（純函式）
 *
 * 與 app-config.js 的分工：
 *   - constants.js：不變的領域枚舉與標籤
 *   - app-config.js：環境、路徑、localStorage、設定 / 匯率讀寫
 *
 * 注意：
 *   - 這是 ES module，需用 <script type="module"> 載入。
 *   - 已同時掛載 window.AppConstants，方便自包含 HTML 的內聯 script 使用。
 *   - 修改 DB_VERSION 時，請同步：
 *       src/db/schema.js
 *       src/config/app-config.js
 *       各 HTML 的 openDB（目前統一為 2）
 * ========================================================= */

/* ---------- 1. 版本與基本識別 ---------- */
export const SCHEMA = Object.freeze({
  DB_NAME: 'expense_tracker_db',
  DB_VERSION: 2,
  EXPORT_SCHEMA_VERSION: 1,
});

export const BASE_CURRENCY = 'HKD';
export const DEFAULT_DISPLAY_CURRENCY = 'HKD';
export const DEFAULT_COUNTRY = 'HK';
export const DEFAULT_CHANNEL = 'offline';
export const DEFAULT_PLATFORM = 'offline';
export const DEFAULT_TRANSACTION_TYPE = 'expense';
export const DEFAULT_QUANTITY = 1;
export const DEFAULT_EXCHANGE_RATE = 1;

/* ---------- 2. 交易類型 ---------- */
export const TRANSACTION_TYPE = Object.freeze({
  EXPENSE: 'expense',
  INCOME: 'income',
});

export const TRANSACTION_TYPE_META = Object.freeze({
  expense: Object.freeze({
    code: 'expense',
    label: '支出',
    sign: -1,
    color: '#dc2626',
    softColor: '#fee2e2',
    badgeClass: 'badge-type-expense',
    amountClass: 'amt-expense',
  }),
  income: Object.freeze({
    code: 'income',
    label: '收入',
    sign: 1,
    color: '#16a34a',
    softColor: '#dcfce7',
    badgeClass: 'badge-type-income',
    amountClass: 'amt-income',
  }),
});

export const TRANSACTION_TYPES = Object.freeze(
  Object.values(TRANSACTION_TYPE_META)
);

export const TRANSACTION_TYPE_LABEL = Object.freeze({
  expense: '支出',
  income: '收入',
});

export const TRANSACTION_TYPE_SIGN = Object.freeze({
  expense: -1,
  income: 1,
});

/* ---------- 3. 渠道與平台 ---------- */
export const CHANNEL = Object.freeze({
  OFFLINE: 'offline',
  ONLINE: 'online',
});

export const CHANNELS = Object.freeze([
  Object.freeze({ code: 'offline', label: '線下' }),
  Object.freeze({ code: 'online', label: '網購' }),
]);

export const CHANNEL_LABEL = Object.freeze({
  offline: '線下',
  online: '網購',
});

export const PLATFORM = Object.freeze({
  OFFLINE: 'offline',
  TAOBAO: 'taobao',
  TMALL: 'tmall',
  JD: 'jd',
  PDD: 'pdd',
  AMAZON: 'amazon',
  SHOPEE: 'shopee',
  RAKUTEN: 'rakuten',
  OTHER_ONLINE: 'other_online',
});

export const PLATFORMS = Object.freeze([
  Object.freeze({ code: 'offline', label: '線下', channel: 'offline' }),
  Object.freeze({ code: 'taobao', label: '淘寶', channel: 'online' }),
  Object.freeze({ code: 'tmall', label: '天貓', channel: 'online' }),
  Object.freeze({ code: 'jd', label: '京東', channel: 'online' }),
  Object.freeze({ code: 'pdd', label: '拼多多', channel: 'online' }),
  Object.freeze({ code: 'amazon', label: 'Amazon', channel: 'online' }),
  Object.freeze({ code: 'shopee', label: 'Shopee', channel: 'online' }),
  Object.freeze({ code: 'rakuten', label: '樂天', channel: 'online' }),
  Object.freeze({ code: 'other_online', label: '其他網購', channel: 'online' }),
]);

export const PLATFORM_LABEL = Object.freeze({
  offline: '線下',
  taobao: '淘寶',
  tmall: '天貓',
  jd: '京東',
  pdd: '拼多多',
  amazon: 'Amazon',
  shopee: 'Shopee',
  rakuten: '樂天',
  other_online: '其他網購',
});

export const PLATFORM_CHANNEL = Object.freeze({
  offline: 'offline',
  taobao: 'online',
  tmall: 'online',
  jd: 'online',
  pdd: 'online',
  amazon: 'online',
  shopee: 'online',
  rakuten: 'online',
  other_online: 'online',
});

export const OFFLINE_PLATFORM_CODES = Object.freeze(['offline']);

export const ONLINE_PLATFORM_CODES = Object.freeze([
  'taobao', 'tmall', 'jd', 'pdd', 'amazon', 'shopee', 'rakuten', 'other_online',
]);

/* ---------- 4. 比較維度 ---------- */
export const COMPARE_DIMENSION = Object.freeze({
  STORE: 'store',
  COUNTRY: 'country',
  PERIOD: 'period',
});

export const COMPARE_DIMENSION_META = Object.freeze({
  store: Object.freeze({
    code: 'store',
    label: '店與店',
    baseline: 'lowest',
    chartTitle: '各店 HKD 價格',
    emptyMessage: '這個商品目前沒有可比店鋪數據。',
  }),
  country: Object.freeze({
    code: 'country',
    label: '國與國',
    baseline: 'lowest',
    chartTitle: '各國 HKD 價格',
    emptyMessage: '這個商品目前沒有可比國家數據。',
  }),
  period: Object.freeze({
    code: 'period',
    label: '時期與時期',
    baseline: 'earliest',
    chartTitle: '各時期 HKD 平均價格',
    emptyMessage: '這個商品目前沒有可比時期數據。',
  }),
});

export const COMPARE_DIMENSIONS = Object.freeze(
  Object.values(COMPARE_DIMENSION_META)
);

export const COMPARE_DIMENSION_LABEL = Object.freeze({
  store: '店與店',
  country: '國與國',
  period: '時期與時期',
});

export const COMPARE_BASELINE = Object.freeze({
  LOWEST: 'lowest',
  EARLIEST: 'earliest',
});

export const COMPARE_BASELINE_META = Object.freeze({
  lowest: Object.freeze({
    code: 'lowest',
    label: '最低價',
    description: '以最低 HKD 價為基準',
  }),
  earliest: Object.freeze({
    code: 'earliest',
    label: '最早時期',
    description: '以最早年份或時期為基準',
  }),
});

export const PERIOD_AGGREGATION = Object.freeze({
  YEAR: 'year',
  MONTH: 'month',
});

/* ---------- 5. Dashboard 與貨幣模式 ---------- */
export const DASHBOARD_VIEW = Object.freeze({
  MONTH: 'month',
  YEAR: 'year',
});

export const DASHBOARD_VIEW_META = Object.freeze({
  month: Object.freeze({
    code: 'month',
    label: '月',
    aggregation: 'day',
    titleSuffix: '每日收支',
  }),
  year: Object.freeze({
    code: 'year',
    label: '年',
    aggregation: 'month',
    titleSuffix: '年每月收支',
  }),
});

export const DASHBOARD_VIEWS = Object.freeze(
  Object.values(DASHBOARD_VIEW_META)
);

export const DISPLAY_CURRENCY_MODE = Object.freeze({
  TRANSACTION_DATE: 'transaction_date',
  LATEST: 'latest',
});

export const RATE_FALLBACK = Object.freeze({
  LATEST_AVAILABLE: 'latest_available',
  BASE_ONLY: 'base_only',
  ERROR: 'error',
});

export const RATE_SOURCE = Object.freeze({
  MANUAL: 'manual',
  API: 'api',
  BANK: 'bank',
  SEED: 'seed',
});

export const RATE_DIRECTION = 'quote_to_base';

/* ---------- 6. 幣種 ---------- */
export const CURRENCY_CODES = Object.freeze([
  'HKD', 'CNY', 'JPY', 'USD', 'TWD', 'KRW', 'SGD', 'GBP', 'EUR',
  'THB', 'MYR', 'AUD', 'CAD', 'VND', 'IDR', 'PHP', 'INR', 'CHF',
  'NZD', 'MOP',
]);

export const ZERO_DECIMAL_CURRENCIES = Object.freeze([
  'JPY', 'KRW', 'VND',
]);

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

export const CURRENCY_NAME_ZH = Object.freeze({
  HKD: '港幣',
  CNY: '人民幣',
  JPY: '日圓',
  USD: '美元',
  TWD: '新台幣',
  KRW: '韓元',
  SGD: '新加坡元',
  GBP: '英鎊',
  EUR: '歐元',
  THB: '泰銖',
  MYR: '馬幣',
  AUD: '澳元',
  CAD: '加元',
  VND: '越南盾',
  IDR: '印尼盾',
  PHP: '菲律賓披索',
  INR: '印度盧比',
  CHF: '瑞士法郎',
  NZD: '紐西蘭元',
  MOP: '澳門元',
});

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

/* ---------- 7. 國家 / 地區 ---------- */
export const COUNTRY_CODES = Object.freeze([
  'HK', 'CN', 'JP', 'TW', 'US', 'KR', 'SG', 'GB', 'EU',
  'TH', 'MY', 'AU', 'CA', 'VN', 'ID', 'PH', 'IN', 'MO',
]);

export const COUNTRY_NAME_ZH = Object.freeze({
  HK: '香港',
  CN: '中國內地',
  JP: '日本',
  TW: '台灣',
  US: '美國',
  KR: '韓國',
  SG: '新加坡',
  GB: '英國',
  EU: '歐盟',
  TH: '泰國',
  MY: '馬來西亞',
  AU: '澳洲',
  CA: '加拿大',
  VN: '越南',
  ID: '印尼',
  PH: '菲律賓',
  IN: '印度',
  MO: '澳門',
});

/* ---------- 8. 頁面與導航 ---------- */
export const PAGE_KEYS = Object.freeze({
  DASHBOARD: 'dashboard',
  TRANSACTIONS: 'transactions',
  PRICES: 'prices',
  COMPARE: 'compare',
  SETTINGS: 'settings',
});

export const PAGES = Object.freeze([
  Object.freeze({
    key: 'dashboard',
    file: 'index.html',
    href: './index.html',
    label: 'Dashboard',
  }),
  Object.freeze({
    key: 'transactions',
    file: 'transactions.html',
    href: './transactions.html',
    label: '交易',
  }),
  Object.freeze({
    key: 'prices',
    file: 'prices.html',
    href: './prices.html',
    label: '物價',
  }),
  Object.freeze({
    key: 'compare',
    file: 'compare.html',
    href: './compare.html',
    label: '比較',
  }),
  Object.freeze({
    key: 'settings',
    file: 'settings.html',
    href: './settings.html',
    label: '設定',
  }),
]);

export const PAGE_ALIASES = Object.freeze({
  '': 'dashboard',
  'index': 'dashboard',
  'index.html': 'dashboard',
  'transactions': 'transactions',
  'transactions.html': 'transactions',
  'prices': 'prices',
  'prices.html': 'prices',
  'compare': 'compare',
  'compare.html': 'compare',
  'settings': 'settings',
  'settings.html': 'settings',
});

/* ---------- 9. 自訂事件名稱（與 main.js 一致） ---------- */
export const EVENT_NAMES = Object.freeze({
  APP_READY: 'app:ready',
  SW_UPDATE_AVAILABLE: 'sw:update-available',
  PWA_INSTALL_AVAILABLE: 'pwa:install-available',
  DATA_CHANGED: 'data:changed',
  THEME_CHANGED: 'theme:changed',
});

/* ---------- 10. 錯誤碼 ---------- */
export const ERROR_CODES = Object.freeze({
  DB_OPEN_FAILED: 'DB_OPEN_FAILED',
  DB_VERSION_ERROR: 'DB_VERSION_ERROR',
  DB_BLOCKED: 'DB_BLOCKED',
  VALIDATION_FAILED: 'VALIDATION_FAILED',
  NOT_FOUND: 'NOT_FOUND',
  IMPORT_FAILED: 'IMPORT_FAILED',
  EXPORT_FAILED: 'EXPORT_FAILED',
  RATE_NOT_FOUND: 'RATE_NOT_FOUND',
  UNKNOWN: 'UNKNOWN',
});

/* ---------- 11. 驗證與日期格式 ---------- */
export const REGEX = Object.freeze({
  ISO_DATE: /^\d{4}-\d{2}-\d{2}$/,
  MONTH_KEY: /^\d{4}-\d{2}$/,
  YEAR_KEY: /^\d{4}$/,
  ISO_DATETIME: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?(Z|[+-]\d{2}:\d{2})?$/,
  UUID: /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
});

export const DATE_FORMATS = Object.freeze({
  ISO_DATE: 'YYYY-MM-DD',
  MONTH_KEY: 'YYYY-MM',
  YEAR_KEY: 'YYYY',
  DATETIME: 'ISO-8601',
});

/* ---------- 12. 圖表顏色（與現有 HTML 一致） ---------- */
export const CHART_COLORS = Object.freeze({
  income: '#16a34a',
  expense: '#dc2626',
  net: '#2563eb',
  primary: '#2563eb',

  incomeFill: 'rgba(22, 163, 74, 0.08)',
  expenseFill: 'rgba(220, 38, 38, 0.08)',
  netFill: 'rgba(37, 99, 235, 0.06)',

  compareBar: 'rgba(37, 99, 235, 0.55)',
  compareBorder: '#2563eb',

  grid: 'rgba(0, 0, 0, 0.06)',
  text: '#1f2328',
  muted: '#6b7280',
});

/* ---------- 13. 匯出 / 匯入 ---------- */
export const EXPORT_FORMAT = Object.freeze({
  JSON: 'json',
  CSV: 'csv',
});

export const EXPORT_MIME = Object.freeze({
  json: 'application/json',
  csv: 'text/csv;charset=utf-8',
});

export const EXPORT_EXTENSIONS = Object.freeze({
  json: '.json',
  csv: '.csv',
});

export const EXPORT_FILE_PREFIX = 'expense-tracker';

export const EXPORT_SECTIONS = Object.freeze([
  'settings',
  'countries',
  'stores',
  'products',
  'exchange_rates',
  'transactions',
  'price_observations',
]);

export const IMPORT_MODE = Object.freeze({
  MERGE: 'merge',
  REPLACE: 'replace',
});

/* ---------- 14. 排序與刪除篩選 ---------- */
export const SORT_DIRECTION = Object.freeze({
  ASC: 'asc',
  DESC: 'desc',
});

export const DELETED_FILTER = Object.freeze({
  ACTIVE_ONLY: 'active',
  INCLUDE_DELETED: 'all',
  DELETED_ONLY: 'deleted',
});

/* ---------- 15. 主題 ---------- */
export const THEME = Object.freeze({
  LIGHT: 'light',
  DARK: 'dark',
});

/* ---------- 16. 查詢 helper（純函式） ---------- */

export function getTransactionTypeLabel(type) {
  return TRANSACTION_TYPE_LABEL[type] || type || '—';
}

export function getTransactionTypeMeta(type) {
  return TRANSACTION_TYPE_META[type] || null;
}

export function getChannelLabel(channel) {
  return CHANNEL_LABEL[channel] || channel || '—';
}

export function getPlatformLabel(code) {
  return PLATFORM_LABEL[code] || code || '—';
}

export function getPlatformChannel(code) {
  if (PLATFORM_CHANNEL[code]) return PLATFORM_CHANNEL[code];
  return isOnlinePlatform(code) ? CHANNEL.ONLINE : CHANNEL.OFFLINE;
}

export function isOnlinePlatform(code) {
  return ONLINE_PLATFORM_CODES.includes(code);
}

export function isOfflinePlatform(code) {
  return OFFLINE_PLATFORM_CODES.includes(code);
}

export function getCompareDimensionMeta(dim) {
  return COMPARE_DIMENSION_META[dim] || null;
}

export function getCompareDimensionLabel(dim) {
  return COMPARE_DIMENSION_LABEL[dim] || dim || '—';
}

export function getCompareBaselineMeta(code) {
  return COMPARE_BASELINE_META[code] || null;
}

export function getDashboardViewMeta(view) {
  return DASHBOARD_VIEW_META[view] || null;
}

export function getCurrencyMinorUnit(code) {
  const unit = MINOR_UNITS[code];
  return unit === undefined ? 2 : unit;
}

export function isZeroDecimalCurrency(code) {
  return ZERO_DECIMAL_CURRENCIES.includes(code);
}

export function getCurrencyName(code) {
  return CURRENCY_NAME_ZH[code] || code || '—';
}

export function getCurrencySymbol(code) {
  return CURRENCY_SYMBOL[code] || code || '';
}

export function getCountryName(code) {
  return COUNTRY_NAME_ZH[code] || code || '—';
}

export function getPageMetaByKey(key) {
  return PAGES.find((p) => p.key === key) || null;
}

export function getPageMetaByFile(fileOrPath) {
  const file = String(fileOrPath || '').split('/').pop() || '';
  const key = PAGE_ALIASES[file] || PAGE_ALIASES[file.replace(/\.html$/, '')];
  return key ? getPageMetaByKey(key) : null;
}

export function resolvePageKey(fileOrPath) {
  if (!fileOrPath) return PAGE_KEYS.DASHBOARD;
  const file = String(fileOrPath).split('/').pop() || '';
  return PAGE_ALIASES[file] || PAGE_ALIASES[file.replace(/\.html$/, '')] || PAGE_KEYS.DASHBOARD;
}

/* ---------- 17. 掛載到 window ---------- */
if (typeof window !== 'undefined') {
  window.AppConstants = Object.assign(window.AppConstants || {}, {
    SCHEMA,
    BASE_CURRENCY,
    DEFAULT_DISPLAY_CURRENCY,
    DEFAULT_COUNTRY,
    DEFAULT_CHANNEL,
    DEFAULT_PLATFORM,
    DEFAULT_TRANSACTION_TYPE,
    DEFAULT_QUANTITY,
    DEFAULT_EXCHANGE_RATE,

    TRANSACTION_TYPE,
    TRANSACTION_TYPE_META,
    TRANSACTION_TYPES,
    TRANSACTION_TYPE_LABEL,
    TRANSACTION_TYPE_SIGN,

    CHANNEL,
    CHANNELS,
    CHANNEL_LABEL,

    PLATFORM,
    PLATFORMS,
    PLATFORM_LABEL,
    PLATFORM_CHANNEL,
    OFFLINE_PLATFORM_CODES,
    ONLINE_PLATFORM_CODES,

    COMPARE_DIMENSION,
    COMPARE_DIMENSION_META,
    COMPARE_DIMENSIONS,
    COMPARE_DIMENSION_LABEL,
    COMPARE_BASELINE,
    COMPARE_BASELINE_META,
    PERIOD_AGGREGATION,

    DASHBOARD_VIEW,
    DASHBOARD_VIEW_META,
    DASHBOARD_VIEWS,
    DISPLAY_CURRENCY_MODE,
    RATE_FALLBACK,
    RATE_SOURCE,
    RATE_DIRECTION,

    CURRENCY_CODES,
    ZERO_DECIMAL_CURRENCIES,
    MINOR_UNITS,
    CURRENCY_NAME_ZH,
    CURRENCY_SYMBOL,

    COUNTRY_CODES,
    COUNTRY_NAME_ZH,

    PAGE_KEYS,
    PAGES,
    PAGE_ALIASES,

    EVENT_NAMES,
    ERROR_CODES,
    REGEX,
    DATE_FORMATS,
    CHART_COLORS,

    EXPORT_FORMAT,
    EXPORT_MIME,
    EXPORT_EXTENSIONS,
    EXPORT_FILE_PREFIX,
    EXPORT_SECTIONS,
    IMPORT_MODE,

    SORT_DIRECTION,
    DELETED_FILTER,
    THEME,

    getTransactionTypeLabel,
    getTransactionTypeMeta,
    getChannelLabel,
    getPlatformLabel,
    getPlatformChannel,
    isOnlinePlatform,
    isOfflinePlatform,
    getCompareDimensionMeta,
    getCompareDimensionLabel,
    getCompareBaselineMeta,
    getDashboardViewMeta,
    getCurrencyMinorUnit,
    isZeroDecimalCurrency,
    getCurrencyName,
    getCurrencySymbol,
    getCountryName,
    getPageMetaByKey,
    getPageMetaByFile,
    resolvePageKey,
  });
}

/* ---------- 18. 預設匯出 ---------- */
export default {
  SCHEMA,
  BASE_CURRENCY,
  DEFAULT_DISPLAY_CURRENCY,
  DEFAULT_COUNTRY,
  DEFAULT_CHANNEL,
  DEFAULT_PLATFORM,
  DEFAULT_TRANSACTION_TYPE,
  DEFAULT_QUANTITY,
  DEFAULT_EXCHANGE_RATE,

  TRANSACTION_TYPE,
  TRANSACTION_TYPE_META,
  TRANSACTION_TYPES,
  TRANSACTION_TYPE_LABEL,
  TRANSACTION_TYPE_SIGN,

  CHANNEL,
  CHANNELS,
  CHANNEL_LABEL,

  PLATFORM,
  PLATFORMS,
  PLATFORM_LABEL,
  PLATFORM_CHANNEL,
  OFFLINE_PLATFORM_CODES,
  ONLINE_PLATFORM_CODES,

  COMPARE_DIMENSION,
  COMPARE_DIMENSION_META,
  COMPARE_DIMENSIONS,
  COMPARE_DIMENSION_LABEL,
  COMPARE_BASELINE,
  COMPARE_BASELINE_META,
  PERIOD_AGGREGATION,

  DASHBOARD_VIEW,
  DASHBOARD_VIEW_META,
  DASHBOARD_VIEWS,
  DISPLAY_CURRENCY_MODE,
  RATE_FALLBACK,
  RATE_SOURCE,
  RATE_DIRECTION,

  CURRENCY_CODES,
  ZERO_DECIMAL_CURRENCIES,
  MINOR_UNITS,
  CURRENCY_NAME_ZH,
  CURRENCY_SYMBOL,

  COUNTRY_CODES,
  COUNTRY_NAME_ZH,

  PAGE_KEYS,
  PAGES,
  PAGE_ALIASES,

  EVENT_NAMES,
  ERROR_CODES,
  REGEX,
  DATE_FORMATS,
  CHART_COLORS,

  EXPORT_FORMAT,
  EXPORT_MIME,
  EXPORT_EXTENSIONS,
  EXPORT_FILE_PREFIX,
  EXPORT_SECTIONS,
  IMPORT_MODE,

  SORT_DIRECTION,
  DELETED_FILTER,
  THEME,

  getTransactionTypeLabel,
  getTransactionTypeMeta,
  getChannelLabel,
  getPlatformLabel,
  getPlatformChannel,
  isOnlinePlatform,
  isOfflinePlatform,
  getCompareDimensionMeta,
  getCompareDimensionLabel,
  getCompareBaselineMeta,
  getDashboardViewMeta,
  getCurrencyMinorUnit,
  isZeroDecimalCurrency,
  getCurrencyName,
  getCurrencySymbol,
  getCountryName,
  getPageMetaByKey,
  getPageMetaByFile,
  resolvePageKey,
};
