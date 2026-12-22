/* =========================================================
 * src/utils/validators.js — 驗證工具（方案一）
 * ---------------------------------------------------------
 * 職責：
 *   1. 基礎型別 / 空值 / 字串長度 / URL
 *   2. 日期、月份、年份、ISO 日期時間、UUID
 *   3. 金額（最小單位整數 / 主單位字串）、匯率
 *   4. 交易類型、渠道、平台、幣種、國家代碼
 *   5. 兩級分類（支出 / 收入），可傳入自訂分類樹
 *   6. 完整紀錄驗證：
 *        validateTransaction
 *        validatePriceObservation
 *        validateProduct
 *        validateStore
 *        validateExchangeRate
 *        validateSettings
 *        validateExportEnvelope
 *   7. 表單驗證：
 *        validateTransactionForm
 *   8. 結果與錯誤輔助：
 *        createError / createResult / mergeResults
 *        groupErrorsByField / firstError / formatErrorMessages
 *
 * 回傳格式統一：
 *   { ok: boolean, errors: ErrorItem[], warnings: ErrorItem[] }
 *   ErrorItem = { field, code, message, value? }
 *
 * 注意：
 *   - 這是 ES module，需用 <script type="module"> 載入。
 *   - 已同時掛載 window.AppValidators。
 *   - 本檔不做匯率折算，只驗證欄位格式與一致性。
 *   - 預設對「未知幣種 / 未填分類 / 未填規格」給 warning；
 *     需要更嚴格時由 options 開啟。
 * ========================================================= */

/* ---------- 1. 常數 ---------- */
export const VALIDATOR_VERSION = '1.0.0';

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
  minRate: 0.000001,
  maxRate: 1_000_000,
  maxIdLength: 128,
});

export const REGEX = Object.freeze({
  ISO_DATE: /^\d{4}-\d{2}-\d{2}$/,
  MONTH_KEY: /^\d{4}-\d{2}$/,
  YEAR_KEY: /^\d{4}$/,
  ISO_DATETIME: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?(Z|[+-]\d{2}:\d{2})?$/,
  UUID: /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
  CURRENCY_CODE: /^[A-Z]{3}$/,
  COUNTRY_CODE: /^[A-Z]{2}$/,
  HTTP_URL: /^https?:\/\/[^\s]+$/i,
});

export const TRANSACTION_TYPES = Object.freeze(['expense', 'income']);
export const CHANNELS = Object.freeze(['offline', 'online']);
export const PLATFORMS = Object.freeze([
  'offline', 'taobao', 'tmall', 'jd', 'pdd',
  'amazon', 'shopee', 'rakuten', 'other_online',
]);

export const ZERO_DECIMAL_CURRENCIES = Object.freeze(['JPY', 'KRW', 'VND']);

export const KNOWN_CURRENCIES = Object.freeze([
  'HKD', 'CNY', 'JPY', 'USD', 'TWD', 'KRW', 'SGD', 'GBP', 'EUR',
  'THB', 'MYR', 'AUD', 'CAD', 'VND', 'IDR', 'PHP', 'INR', 'CHF',
  'NZD', 'MOP',
]);

export const KNOWN_COUNTRIES = Object.freeze([
  'HK', 'CN', 'JP', 'TW', 'US', 'KR', 'SG', 'GB', 'EU',
  'TH', 'MY', 'AU', 'CA', 'VN', 'ID', 'PH', 'IN', 'MO',
]);

export const DEFAULT_EXPENSE_CATEGORIES = Object.freeze({
  '餐飲': Object.freeze(['三餐', '外賣', '零食', '飲料', '買菜']),
  '居住': Object.freeze(['房租/房貸', '水電燃氣', '物業', '網絡']),
  '交通': Object.freeze(['公交地鐵', '打車', '油費', '停車', '維修']),
  '購物': Object.freeze(['日用品', '服飾', '數碼', '家居']),
  '休閒娛樂': Object.freeze(['電影', '遊戲', '旅行', '聚會', '訂閱服務']),
  '其他': Object.freeze(['醫療', '教育', '人情', '保險', '手續費']),
});

export const DEFAULT_INCOME_CATEGORIES = Object.freeze({
  '薪資': Object.freeze(['月薪', '獎金', '加班費']),
  '投資': Object.freeze(['股息', '利息', '資本利得']),
  '其他收入': Object.freeze(['兼職', '退款', '人情', '其他']),
});

export const DEFAULT_CATEGORY_TREES = Object.freeze({
  expense: DEFAULT_EXPENSE_CATEGORIES,
  income: DEFAULT_INCOME_CATEGORIES,
});

/* ---------- 2. 錯誤與結果工廠 ---------- */

export function createError(field, code, message, value) {
  const err = { field, code, message };
  if (value !== undefined) err.value = value;
  return err;
}

export function createResult(errors = [], warnings = []) {
  return {
    ok: errors.length === 0,
    errors,
    warnings,
  };
}

export function mergeResults(...results) {
  const errors = [];
  const warnings = [];
  for (const r of results) {
    if (!r) continue;
    if (Array.isArray(r.errors)) errors.push(...r.errors);
    if (Array.isArray(r.warnings)) warnings.push(...r.warnings);
  }
  return createResult(errors, warnings);
}

export function groupErrorsByField(errors = []) {
  const out = {};
  for (const err of errors || []) {
    if (!err || !err.field) continue;
    if (!out[err.field]) out[err.field] = [];
    out[err.field].push(err.message || err.code || 'Invalid value');
  }
  return out;
}

export function firstError(errors = []) {
  return Array.isArray(errors) && errors.length > 0 ? errors[0] : null;
}

export function formatErrorMessages(errors = [], separator = '；') {
  return (errors || [])
    .map((e) => e && e.message ? e.message : String(e))
    .filter(Boolean)
    .join(separator);
}

/* ---------- 3. 基礎型別 ---------- */

export function isEmpty(value) {
  if (value === null || value === undefined) return true;
  if (typeof value === 'string') return value.trim() === '';
  if (Array.isArray(value)) return value.length === 0;
  if (typeof value === 'object') return Object.keys(value).length === 0;
  return false;
}

export function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim() !== '';
}

export function isPlainObject(value) {
  if (value === null || typeof value !== 'object') return false;
  if (Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

export function isArray(value) {
  return Array.isArray(value);
}

export function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

export function isInteger(value) {
  return typeof value === 'number' && Number.isInteger(value);
}

export function isWithinLength(value, maxLength) {
  if (value === null || value === undefined) return true;
  return String(value).length <= maxLength;
}

export function isValidHttpUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return true; // 空值由必填決定
  const s = value.trim();
  if (s.length > LIMITS.maxUrlLength) return false;
  if (!REGEX.HTTP_URL.test(s)) return false;
  try {
    const u = new URL(s);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

/* ---------- 4. 日期與識別碼 ---------- */

export function isISODate(value) {
  if (typeof value !== 'string' || !REGEX.ISO_DATE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() + 1 === m &&
    dt.getUTCDate() === d
  );
}

export function isMonthKey(value) {
  if (typeof value !== 'string' || !REGEX.MONTH_KEY.test(value)) return false;
  const m = Number(value.slice(5, 7));
  return m >= 1 && m <= 12;
}

export function isYearKey(value) {
  if (typeof value !== 'string' || !REGEX.YEAR_KEY.test(value)) return false;
  const y = Number(value);
  return y >= LIMITS.minYear && y <= LIMITS.maxYear;
}

export function isISODateTime(value) {
  if (typeof value !== 'string' || !REGEX.ISO_DATETIME.test(value)) return false;
  const dt = new Date(value);
  return !Number.isNaN(dt.getTime());
}

export function isUUID(value) {
  return typeof value === 'string' && REGEX.UUID.test(value.trim());
}

export function isValidIdValue(value, options = {}) {
  const { allowEmpty = true } = options;
  if (value === null || value === undefined || value === '') return allowEmpty;
  if (typeof value !== 'string') return false;
  const s = value.trim();
  if (!s || s.length > LIMITS.maxIdLength) return false;
  return isUUID(s) || /^[A-Za-z0-9_-]+$/.test(s);
}

/* ---------- 5. 金額與匯率 ---------- */

export function getMinorUnit(currency) {
  if (typeof currency !== 'string') return 2;
  return ZERO_DECIMAL_CURRENCIES.includes(currency.toUpperCase()) ? 0 : 2;
}

export function getMinorFactor(currency) {
  return getMinorUnit(currency) === 0 ? 1 : 100;
}

export function isValidAmountMinor(value, options = {}) {
  const {
    allowNegative = false,
    allowZero = true,
    max = LIMITS.maxAmountMinor,
  } = options;

  if (!isInteger(value)) return false;
  if (!allowNegative && value < 0) return false;
  if (!allowZero && value === 0) return false;
  if (Math.abs(value) > max) return false;
  return true;
}

/**
 * 解析主單位金額（字串或數字）→ 最小單位整數
 * 非法回傳 null。
 */
export function parseAmountMajorToMinor(input, currency = 'HKD') {
  if (input === null || input === undefined) return null;

  if (typeof input === 'number') {
    if (!Number.isFinite(input)) return null;
    return Math.round(input * getMinorFactor(currency));
  }

  let s = String(input).trim();
  if (!s) return null;

  // 移除常見貨幣符號、千分位、空白
  s = s.replace(/[HK$¥€£₩฿₫₹₱,，\s]/gi, '');

  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  const n = parseFloat(s);
  if (!Number.isFinite(n)) return null;
  return Math.round(n * getMinorFactor(currency));
}

export function isValidAmountMajor(input, currency = 'HKD', options = {}) {
  const minor = parseAmountMajorToMinor(input, currency);
  if (minor === null) return false;
  return isValidAmountMinor(minor, options);
}

export function isValidExchangeRate(value) {
  if (!isFiniteNumber(value)) return false;
  return value >= LIMITS.minRate && value <= LIMITS.maxRate;
}

/* ---------- 6. 枚舉與代碼 ---------- */

export function isValidTransactionType(value) {
  return TRANSACTION_TYPES.includes(value);
}

export function isValidChannel(value) {
  return CHANNELS.includes(value);
}

export function isValidPlatform(value) {
  return PLATFORMS.includes(value);
}

/**
 * 渠道與平台是否一致：
 *   offline → platform 必須是 offline
 *   online  → platform 不可為 offline
 */
export function isValidPlatformForChannel(channel, platform) {
  if (!isValidChannel(channel)) return false;
  if (!isValidPlatform(platform)) return false;
  if (channel === 'offline') return platform === 'offline';
  return platform !== 'offline';
}

export function isValidCurrencyCode(value) {
  if (typeof value !== 'string') return false;
  return REGEX.CURRENCY_CODE.test(value.trim().toUpperCase());
}

export function isKnownCurrency(value) {
  if (typeof value !== 'string') return false;
  return KNOWN_CURRENCIES.includes(value.trim().toUpperCase());
}

export function isValidCountryCode(value) {
  if (typeof value !== 'string') return false;
  return REGEX.COUNTRY_CODE.test(value.trim().toUpperCase());
}

export function isKnownCountry(value) {
  if (typeof value !== 'string') return false;
  return KNOWN_COUNTRIES.includes(value.trim().toUpperCase());
}

/* ---------- 7. 分類 ---------- */

export function getCategoryTree(type = 'expense', options = {}) {
  const trees = options.categoryTrees || DEFAULT_CATEGORY_TREES;
  return trees[type] || DEFAULT_EXPENSE_CATEGORIES;
}

export function isValidCategory(type, category, options = {}) {
  if (!category) return false;
  const tree = getCategoryTree(type, options);
  return Object.prototype.hasOwnProperty.call(tree, category);
}

export function isValidSubcategory(type, category, subcategory, options = {}) {
  if (!subcategory) return true;
  const tree = getCategoryTree(type, options);
  const subs = tree[category];
  if (!Array.isArray(subs) && !subs) return false;
  return Array.from(subs).includes(subcategory);
}

/* ---------- 8. 交易驗證 ---------- */

/**
 * 驗證持久化交易紀錄（IndexedDB 欄位）
 *
 * @param {Object} record
 * @param {Object} [options]
 * @param {boolean} [options.requireCategory=false]   true → 缺分類為 error；否則 warning
 * @param {boolean} [options.requireStore=true]
 * @param {boolean} [options.requireCurrencyKnown=false] true → 未知幣種為 error；否則 warning
 * @param {Object} [options.categoryTrees]
 * @param {Object} [options.limits]
 * @returns {{ok:boolean, errors:Array, warnings:Array}}
 */
export function validateTransaction(record, options = {}) {
  const {
    requireCategory = false,
    requireStore = true,
    requireCurrencyKnown = false,
    requireCurrencyCode = false,
    categoryTrees,
    limits = LIMITS,
  } = options;

  const errors = [];
  const warnings = [];

  if (!isPlainObject(record)) {
    return createResult([createError('', 'INVALID_RECORD', '交易紀錄必須是物件')], []);
  }

  // id
  if (record.id !== undefined && record.id !== null && record.id !== '') {
    if (!isValidIdValue(record.id, { allowEmpty: true })) {
      errors.push(createError('id', 'INVALID_ID', 'ID 格式錯誤', record.id));
    }
  }

  // date
  if (!record.date || !isISODate(record.date)) {
    errors.push(createError('date', 'INVALID_DATE', '日期格式需為 YYYY-MM-DD', record.date));
  } else {
    const y = Number(record.date.slice(0, 4));
    if (y < limits.minYear || y > limits.maxYear) {
      warnings.push(createError('date', 'YEAR_OUT_OF_RANGE', `年份超出 ${limits.minYear}–${limits.maxYear}`, record.date));
    }
  }

  // month_key / year_key
  if (record.month_key && !isMonthKey(record.month_key)) {
    errors.push(createError('month_key', 'INVALID_MONTH_KEY', 'month_key 格式需為 YYYY-MM', record.month_key));
  }
  if (record.year_key && !isYearKey(record.year_key)) {
    errors.push(createError('year_key', 'INVALID_YEAR_KEY', 'year_key 格式需為 YYYY', record.year_key));
  }
  if (isISODate(record.date)) {
    const expectedMonth = record.date.slice(0, 7);
    const expectedYear = record.date.slice(0, 4);
    if (record.month_key && record.month_key !== expectedMonth) {
      warnings.push(createError('month_key', 'MONTH_KEY_MISMATCH', `month_key 與 date 不一致（應為 ${expectedMonth}）`, record.month_key));
    }
    if (record.year_key && String(record.year_key) !== expectedYear) {
      warnings.push(createError('year_key', 'YEAR_KEY_MISMATCH', `year_key 與 date 不一致（應為 ${expectedYear}）`, record.year_key));
    }
  }

  // type
  if (!isValidTransactionType(record.type)) {
    errors.push(createError('type', 'INVALID_TYPE', '類型只能是 income 或 expense', record.type));
  }

  // channel / platform
  if (!isValidChannel(record.channel)) {
    errors.push(createError('channel', 'INVALID_CHANNEL', '渠道只能是 offline 或 online', record.channel));
  }
  if (!isValidPlatform(record.platform)) {
    errors.push(createError('platform', 'INVALID_PLATFORM', '平台代碼無效', record.platform));
  }
  if (isValidChannel(record.channel) && isValidPlatform(record.platform)) {
    if (!isValidPlatformForChannel(record.channel, record.platform)) {
      errors.push(createError(
        'platform',
        'PLATFORM_CHANNEL_MISMATCH',
        record.channel === 'offline'
          ? '線下交易的平台必須是 offline'
          : '網購交易不可使用 offline 平台',
        record.platform
      ));
    }
  }

  // store_name
  if (requireStore && !isNonEmptyString(record.store_name)) {
    errors.push(createError('store_name', 'MISSING_STORE', '店名必填', record.store_name));
  } else if (record.store_name && !isWithinLength(record.store_name, limits.maxStoreNameLength)) {
    errors.push(createError('store_name', 'STORE_TOO_LONG', `店名不可超過 ${limits.maxStoreNameLength} 字`, record.store_name));
  }

  // product_name
  if (record.product_name && !isWithinLength(record.product_name, limits.maxProductNameLength)) {
    errors.push(createError('product_name', 'PRODUCT_TOO_LONG', `產品名不可超過 ${limits.maxProductNameLength} 字`, record.product_name));
  }

  // currency
  if (!isNonEmptyString(record.original_currency)) {
    errors.push(createError('original_currency', 'MISSING_CURRENCY', '貨幣必填', record.original_currency));
  } else if (requireCurrencyCode && !isValidCurrencyCode(record.original_currency)) {
    errors.push(createError('original_currency', 'INVALID_CURRENCY', '貨幣代碼需為 3 位大寫字母', record.original_currency));
  } else if (!isKnownCurrency(record.original_currency)) {
    const msg = `未知貨幣代碼: ${record.original_currency}`;
    if (requireCurrencyKnown) {
      errors.push(createError('original_currency', 'UNKNOWN_CURRENCY', msg, record.original_currency));
    } else {
      warnings.push(createError('original_currency', 'UNKNOWN_CURRENCY', msg, record.original_currency));
    }
  }

  // original_amount_minor
  if (!isValidAmountMinor(record.original_amount_minor, {
    allowZero: true,
    max: limits.maxAmountMinor,
  })) {
    errors.push(createError(
      'original_amount_minor',
      'INVALID_AMOUNT',
      '原幣金額需為非負整數最小單位，且不超過上限',
      record.original_amount_minor
    ));
  }

  // exchange_rate
  if (!isValidExchangeRate(record.exchange_rate)) {
    errors.push(createError('exchange_rate', 'INVALID_RATE', '匯率需為正數', record.exchange_rate));
  }

  // base_currency / base_amount_minor
  if (!isNonEmptyString(record.base_currency)) {
    errors.push(createError('base_currency', 'MISSING_BASE_CURRENCY', '基準幣必填', record.base_currency));
  } else if (!isKnownCurrency(record.base_currency)) {
    warnings.push(createError('base_currency', 'UNKNOWN_BASE_CURRENCY', `未知基準幣: ${record.base_currency}`, record.base_currency));
  }

  if (!isValidAmountMinor(record.base_amount_minor, {
    allowZero: true,
    max: limits.maxAmountMinor,
  })) {
    errors.push(createError(
      'base_amount_minor',
      'INVALID_BASE_AMOUNT',
      'HKD 折算金額需為非負整數最小單位，且不超過上限',
      record.base_amount_minor
    ));
  }

  // category
  if (!record.category) {
    const msg = '未填分類，列表會顯示「未分類」';
    if (requireCategory) {
      errors.push(createError('category', 'MISSING_CATEGORY', '分類必填', record.category));
    } else {
      warnings.push(createError('category', 'MISSING_CATEGORY', msg, record.category));
    }
  } else if (
    isValidTransactionType(record.type) &&
    !isValidCategory(record.type, record.category, { categoryTrees })
  ) {
    warnings.push(createError('category', 'UNKNOWN_CATEGORY', `非預設分類: ${record.category}`, record.category));
  }

  // subcategory
  if (
    record.subcategory &&
    record.category &&
    isValidTransactionType(record.type) &&
    !isValidSubcategory(record.type, record.category, record.subcategory, { categoryTrees })
  ) {
    warnings.push(createError(
      'subcategory',
      'UNKNOWN_SUBCATEGORY',
      `子分類「${record.subcategory}」不在「${record.category}」下`,
      record.subcategory
    ));
  }

  // note / order_id / product_url
  if (record.note && !isWithinLength(record.note, limits.maxNoteLength)) {
    errors.push(createError('note', 'NOTE_TOO_LONG', `備註不可超過 ${limits.maxNoteLength} 字`, record.note));
  }
  if (record.order_id && !isWithinLength(record.order_id, limits.maxOrderIdLength)) {
    errors.push(createError('order_id', 'ORDER_ID_TOO_LONG', `訂單編號不可超過 ${limits.maxOrderIdLength} 字`, record.order_id));
  }
  if (record.product_url && !isValidHttpUrl(record.product_url)) {
    errors.push(createError('product_url', 'INVALID_URL', '商品連結必須是有效的 http(s) URL', record.product_url));
  }

  // quantity / shipping_fee_minor
  if (record.quantity !== undefined && record.quantity !== null) {
    if (!isInteger(record.quantity) || record.quantity < 1) {
      errors.push(createError('quantity', 'INVALID_QUANTITY', '數量必須是大於或等於 1 的整數', record.quantity));
    }
  }
  if (record.shipping_fee_minor !== undefined && record.shipping_fee_minor !== null) {
    if (!isInteger(record.shipping_fee_minor) || record.shipping_fee_minor < 0) {
      errors.push(createError('shipping_fee_minor', 'INVALID_SHIPPING', '運費需為非負整數最小單位', record.shipping_fee_minor));
    }
  }

  // deleted_at
  if (record.deleted_at !== undefined && record.deleted_at !== null && record.deleted_at !== '') {
    if (!isISODateTime(record.deleted_at)) {
      warnings.push(createError('deleted_at', 'INVALID_DELETED_AT', 'deleted_at 應為 ISO 時間字串', record.deleted_at));
    }
  }

  return createResult(errors, warnings);
}

/* ---------- 9. 物價觀察驗證 ---------- */

/**
 * 驗證持久化物價觀察紀錄
 *
 * @param {Object} record
 * @param {Object} [options]
 * @param {boolean} [options.requireSpec=false]     true → 缺規格為 error；否則 warning
 * @param {boolean} [options.requireUnit=false]
 * @param {boolean} [options.requireCountry=true]
 * @param {boolean} [options.requireCurrencyKnown=false]
 * @returns {{ok:boolean, errors:Array, warnings:Array}}
 */
export function validatePriceObservation(record, options = {}) {
  const {
    requireSpec = false,
    requireUnit = false,
    requireCountry = true,
    requireCurrencyKnown = false,
    requireCurrencyCode = false,
    limits = LIMITS,
  } = options;

  const errors = [];
  const warnings = [];

  if (!isPlainObject(record)) {
    return createResult([createError('', 'INVALID_RECORD', '物價紀錄必須是物件')], []);
  }

  if (record.id !== undefined && record.id !== null && record.id !== '') {
    if (!isValidIdValue(record.id, { allowEmpty: true })) {
      errors.push(createError('id', 'INVALID_ID', 'ID 格式錯誤', record.id));
    }
  }

  // date
  if (!record.date || !isISODate(record.date)) {
    errors.push(createError('date', 'INVALID_DATE', '日期格式需為 YYYY-MM-DD', record.date));
  } else {
    const y = Number(record.date.slice(0, 4));
    if (y < limits.minYear || y > limits.maxYear) {
      warnings.push(createError('date', 'YEAR_OUT_OF_RANGE', `年份超出 ${limits.minYear}–${limits.maxYear}`, record.date));
    }
  }

  if (record.month_key && !isMonthKey(record.month_key)) {
    errors.push(createError('month_key', 'INVALID_MONTH_KEY', 'month_key 格式需為 YYYY-MM', record.month_key));
  }
  if (record.year_key && !isYearKey(record.year_key)) {
    errors.push(createError('year_key', 'INVALID_YEAR_KEY', 'year_key 格式需為 YYYY', record.year_key));
  }

  // product
  if (!isNonEmptyString(record.product_name)) {
    errors.push(createError('product_name', 'MISSING_PRODUCT', '商品名稱必填', record.product_name));
  } else if (!isWithinLength(record.product_name, limits.maxProductNameLength)) {
    errors.push(createError('product_name', 'PRODUCT_TOO_LONG', `商品名稱不可超過 ${limits.maxProductNameLength} 字`, record.product_name));
  }

  if (requireSpec && !isNonEmptyString(record.product_spec)) {
    errors.push(createError('product_spec', 'MISSING_SPEC', '規格必填', record.product_spec));
  } else if (record.product_spec && !isWithinLength(record.product_spec, limits.maxSpecLength)) {
    errors.push(createError('product_spec', 'SPEC_TOO_LONG', `規格不可超過 ${limits.maxSpecLength} 字`, record.product_spec));
  }

  if (requireUnit && !isNonEmptyString(record.product_unit)) {
    errors.push(createError('product_unit', 'MISSING_UNIT', '單位必填', record.product_unit));
  } else if (record.product_unit && !isWithinLength(record.product_unit, limits.maxUnitLength)) {
    errors.push(createError('product_unit', 'UNIT_TOO_LONG', `單位不可超過 ${limits.maxUnitLength} 字`, record.product_unit));
  }

  if (!record.product_spec && !record.product_unit) {
    warnings.push(createError('product_spec', 'MISSING_SPEC_UNIT', '未填規格/單位，跨包裝比較可能不準確'));
  }

  // store
  if (!isNonEmptyString(record.store_name)) {
    errors.push(createError('store_name', 'MISSING_STORE', '店名必填', record.store_name));
  } else if (!isWithinLength(record.store_name, limits.maxStoreNameLength)) {
    errors.push(createError('store_name', 'STORE_TOO_LONG', `店名不可超過 ${limits.maxStoreNameLength} 字`, record.store_name));
  }

  // country
  if (requireCountry && !isNonEmptyString(record.country_code)) {
    errors.push(createError('country_code', 'MISSING_COUNTRY', '國家/地區必填', record.country_code));
  } else if (record.country_code) {
    if (!isValidCountryCode(record.country_code)) {
      errors.push(createError('country_code', 'INVALID_COUNTRY', '國家代碼需為 2 位大寫字母', record.country_code));
    } else if (!isKnownCountry(record.country_code)) {
      warnings.push(createError('country_code', 'UNKNOWN_COUNTRY', `未在預設清單中的國家代碼: ${record.country_code}`, record.country_code));
    }
  }

  // currency / amount
  if (!isNonEmptyString(record.original_currency)) {
    errors.push(createError('original_currency', 'MISSING_CURRENCY', '貨幣必填', record.original_currency));
  } else if (requireCurrencyCode && !isValidCurrencyCode(record.original_currency)) {
    errors.push(createError('original_currency', 'INVALID_CURRENCY', '貨幣代碼需為 3 位大寫字母', record.original_currency));
  } else if (!isKnownCurrency(record.original_currency)) {
    const msg = `未知貨幣代碼: ${record.original_currency}`;
    if (requireCurrencyKnown) {
      errors.push(createError('original_currency', 'UNKNOWN_CURRENCY', msg, record.original_currency));
    } else {
      warnings.push(createError('original_currency', 'UNKNOWN_CURRENCY', msg, record.original_currency));
    }
  }

  if (!isValidAmountMinor(record.original_amount_minor, {
    allowZero: true,
    max: limits.maxAmountMinor,
  })) {
    errors.push(createError(
      'original_amount_minor',
      'INVALID_AMOUNT',
      '價格需為非負整數最小單位，且不超過上限',
      record.original_amount_minor
    ));
  }

  if (!isValidExchangeRate(record.exchange_rate)) {
    errors.push(createError('exchange_rate', 'INVALID_RATE', '匯率需為正數', record.exchange_rate));
  }

  if (!isNonEmptyString(record.base_currency)) {
    errors.push(createError('base_currency', 'MISSING_BASE_CURRENCY', '基準幣必填', record.base_currency));
  } else if (!isKnownCurrency(record.base_currency)) {
    warnings.push(createError('base_currency', 'UNKNOWN_BASE_CURRENCY', `未知基準幣: ${record.base_currency}`, record.base_currency));
  }

  if (!isValidAmountMinor(record.base_amount_minor, {
    allowZero: true,
    max: limits.maxAmountMinor,
  })) {
    errors.push(createError(
      'base_amount_minor',
      'INVALID_BASE_AMOUNT',
      'HKD 折算金額需為非負整數最小單位，且不超過上限',
      record.base_amount_minor
    ));
  }

  if (record.note && !isWithinLength(record.note, limits.maxNoteLength)) {
    errors.push(createError('note', 'NOTE_TOO_LONG', `備註不可超過 ${limits.maxNoteLength} 字`, record.note));
  }

  return createResult(errors, warnings);
}

/* ---------- 10. 商品 / 店鋪 / 匯率 / 設定 ---------- */

export function validateProduct(record, options = {}) {
  const { limits = LIMITS } = options;
  const errors = [];
  const warnings = [];

  if (!isPlainObject(record)) {
    return createResult([createError('', 'INVALID_RECORD', '商品紀錄必須是物件')], []);
  }

  if (!isNonEmptyString(record.name)) {
    errors.push(createError('name', 'MISSING_NAME', '商品名稱必填', record.name));
  } else if (!isWithinLength(record.name, limits.maxProductNameLength)) {
    errors.push(createError('name', 'NAME_TOO_LONG', `商品名稱不可超過 ${limits.maxProductNameLength} 字`, record.name));
  }

  if (record.spec && !isWithinLength(record.spec, limits.maxSpecLength)) {
    errors.push(createError('spec', 'SPEC_TOO_LONG', `規格不可超過 ${limits.maxSpecLength} 字`, record.spec));
  }

  if (record.unit && !isWithinLength(record.unit, limits.maxUnitLength)) {
    errors.push(createError('unit', 'UNIT_TOO_LONG', `單位不可超過 ${limits.maxUnitLength} 字`, record.unit));
  }

  if (!record.spec && !record.unit) {
    warnings.push(createError('spec', 'MISSING_SPEC_UNIT', '未填規格/單位，跨包裝比較可能不準確'));
  }

  return createResult(errors, warnings);
}

export function validateStore(record, options = {}) {
  const { limits = LIMITS, requireCountry = true } = options;
  const errors = [];
  const warnings = [];

  if (!isPlainObject(record)) {
    return createResult([createError('', 'INVALID_RECORD', '店鋪紀錄必須是物件')], []);
  }

  if (!isNonEmptyString(record.name)) {
    errors.push(createError('name', 'MISSING_NAME', '店名必填', record.name));
  } else if (!isWithinLength(record.name, limits.maxStoreNameLength)) {
    errors.push(createError('name', 'NAME_TOO_LONG', `店名不可超過 ${limits.maxStoreNameLength} 字`, record.name));
  }

  if (requireCountry && !isNonEmptyString(record.country_code)) {
    errors.push(createError('country_code', 'MISSING_COUNTRY', '國家/地區必填', record.country_code));
  } else if (record.country_code) {
    if (!isValidCountryCode(record.country_code)) {
      errors.push(createError('country_code', 'INVALID_COUNTRY', '國家代碼需為 2 位大寫字母', record.country_code));
    } else if (!isKnownCountry(record.country_code)) {
      warnings.push(createError('country_code', 'UNKNOWN_COUNTRY', `未在預設清單中的國家代碼: ${record.country_code}`, record.country_code));
    }
  }

  return createResult(errors, warnings);
}

export function validateExchangeRate(record) {
  const errors = [];
  const warnings = [];

  if (!isPlainObject(record)) {
    return createResult([createError('', 'INVALID_RECORD', '匯率紀錄必須是物件')], []);
  }

  if (!isNonEmptyString(record.base_currency)) {
    errors.push(createError('base_currency', 'MISSING_BASE_CURRENCY', '基準幣必填', record.base_currency));
  } else if (!isKnownCurrency(record.base_currency)) {
    warnings.push(createError('base_currency', 'UNKNOWN_CURRENCY', `未知貨幣: ${record.base_currency}`, record.base_currency));
  }

  if (!isNonEmptyString(record.quote_currency)) {
    errors.push(createError('quote_currency', 'MISSING_QUOTE_CURRENCY', '報價幣必填', record.quote_currency));
  } else if (!isKnownCurrency(record.quote_currency)) {
    warnings.push(createError('quote_currency', 'UNKNOWN_CURRENCY', `未知貨幣: ${record.quote_currency}`, record.quote_currency));
  }

  if (!isValidExchangeRate(record.rate)) {
    errors.push(createError('rate', 'INVALID_RATE', '匯率需為正數', record.rate));
  }

  if (!record.date || !isISODate(record.date)) {
    errors.push(createError('date', 'INVALID_DATE', '日期格式需為 YYYY-MM-DD', record.date));
  }

  return createResult(errors, warnings);
}

export function validateSettings(settings) {
  const errors = [];
  const warnings = [];

  if (!isPlainObject(settings)) {
    return createResult([createError('', 'INVALID_SETTINGS', '設定必須是物件')], []);
  }

  const base = settings?.currency?.base_currency;
  if (base !== undefined) {
    if (!isNonEmptyString(base)) {
      errors.push(createError('currency.base_currency', 'MISSING_BASE_CURRENCY', '基準幣必填', base));
    } else if (!isKnownCurrency(base)) {
      warnings.push(createError('currency.base_currency', 'UNKNOWN_CURRENCY', `未知基準幣: ${base}`, base));
    }
  }

  const display = settings?.currency?.display_currency;
  if (display !== undefined) {
    if (!isNonEmptyString(display)) {
      errors.push(createError('currency.display_currency', 'MISSING_DISPLAY_CURRENCY', '顯示幣必填', display));
    } else if (!isKnownCurrency(display)) {
      warnings.push(createError('currency.display_currency', 'UNKNOWN_CURRENCY', `未知顯示幣: ${display}`, display));
    }
  }

  return createResult(errors, warnings);
}

/* ---------- 11. 匯入檔外層驗證 ---------- */

export const EXPORT_DATA_KEYS = Object.freeze([
  'settings',
  'countries',
  'stores',
  'products',
  'exchange_rates',
  'transactions',
  'price_observations',
]);

/**
 * 驗證匯出 JSON 外層結構
 * @param {Object} envelope
 * @param {Object} [options]
 * @param {number} [options.maxSchemaVersion=1]
 * @returns {{ok:boolean, errors:Array, warnings:Array}}
 */
export function validateExportEnvelope(envelope, options = {}) {
  const { maxSchemaVersion = 1 } = options;
  const errors = [];
  const warnings = [];

  if (!isPlainObject(envelope)) {
    return createResult([createError('', 'INVALID_ROOT', '匯出檔最外層必須是物件')], []);
  }

  if (envelope.schema_version === undefined || envelope.schema_version === null) {
    errors.push(createError('schema_version', 'MISSING_SCHEMA_VERSION', '缺少 schema_version'));
  } else if (!isFiniteNumber(envelope.schema_version)) {
    errors.push(createError('schema_version', 'INVALID_SCHEMA_VERSION', 'schema_version 必須是數字', envelope.schema_version));
  } else if (envelope.schema_version > maxSchemaVersion) {
    warnings.push(createError(
      'schema_version',
      'NEWER_SCHEMA_VERSION',
      `匯出檔版本 ${envelope.schema_version} 高於目前支援版本 ${maxSchemaVersion}`,
      envelope.schema_version
    ));
  }

  if (!isPlainObject(envelope.data)) {
    errors.push(createError('data', 'MISSING_DATA', '缺少 data 區塊或格式錯誤'));
  } else {
    for (const key of EXPORT_DATA_KEYS) {
      if (envelope.data[key] === undefined) {
        warnings.push(createError(`data.${key}`, 'MISSING_SECTION', `data.${key} 不存在，匯入時視為空陣列`));
      } else if (!Array.isArray(envelope.data[key])) {
        errors.push(createError(`data.${key}`, 'INVALID_SECTION', `data.${key} 必須是陣列`));
      }
    }
  }

  return createResult(errors, warnings);
}

/* ---------- 12. 表單驗證 ---------- */

/**
 * 驗證交易表單輸入（尚未換算 base_amount_minor）
 * 適合在呼叫 service 前先做欄位檢查。
 *
 * @param {Object} form
 * @param {Object} [options]
 * @param {boolean} [options.requireCategory=true]
 * @param {Object} [options.categoryTrees]
 * @param {string} [options.baseCurrency='HKD']
 * @returns {{ok:boolean, errors:Array, warnings:Array, parsed:Object}}
 */
export function validateTransactionForm(form, options = {}) {
  const {
    requireCategory = true,
    requireStore = true,
    categoryTrees,
    baseCurrency = 'HKD',
    limits = LIMITS,
  } = options;

  const errors = [];
  const warnings = [];
  const parsed = {};

  if (!isPlainObject(form)) {
    return {
      ...createResult([createError('', 'INVALID_FORM', '表單資料必須是物件')], []),
      parsed,
    };
  }

  // date
  const date = String(form.date ?? '').trim();
  if (!isISODate(date)) {
    errors.push(createError('date', 'INVALID_DATE', '日期格式需為 YYYY-MM-DD', form.date));
  } else {
    parsed.date = date;
  }

  // type
  const type = form.type === 'income' ? 'income' : form.type === 'expense' ? 'expense' : '';
  if (!isValidTransactionType(type)) {
    errors.push(createError('type', 'INVALID_TYPE', '類型只能是 income 或 expense', form.type));
  } else {
    parsed.type = type;
  }

  // channel / platform
  let channel = String(form.channel ?? '').trim();
  let platform = String(form.platform ?? '').trim();

  if (!isValidChannel(channel)) {
    errors.push(createError('channel', 'INVALID_CHANNEL', '渠道只能是 offline 或 online', form.channel));
  }
  if (!isValidPlatform(platform)) {
    errors.push(createError('platform', 'INVALID_PLATFORM', '平台代碼無效', form.platform));
  }

  if (isValidChannel(channel) && isValidPlatform(platform)) {
    if (channel === 'offline') {
      platform = 'offline';
    } else if (platform === 'offline') {
      platform = 'taobao';
    }
    parsed.channel = channel;
    parsed.platform = platform;
  }

  // store
  const storeName = String(form.store_name ?? form.store ?? '').trim();
  if (requireStore && !storeName) {
    errors.push(createError('store_name', 'MISSING_STORE', '店名必填', form.store_name));
  } else if (storeName && !isWithinLength(storeName, limits.maxStoreNameLength)) {
    errors.push(createError('store_name', 'STORE_TOO_LONG', `店名不可超過 ${limits.maxStoreNameLength} 字`, storeName));
  } else {
    parsed.store_name = storeName;
  }

  // product
  const productName = String(form.product_name ?? form.product ?? '').trim();
  if (productName && !isWithinLength(productName, limits.maxProductNameLength)) {
    errors.push(createError('product_name', 'PRODUCT_TOO_LONG', `產品名不可超過 ${limits.maxProductNameLength} 字`, productName));
  } else {
    parsed.product_name = productName;
  }

  // currency
  const currency = String(form.original_currency ?? form.currency ?? '').trim().toUpperCase();
  if (!currency) {
    errors.push(createError('original_currency', 'MISSING_CURRENCY', '貨幣必填', form.original_currency));
  } else if (!isValidCurrencyCode(currency)) {
    errors.push(createError('original_currency', 'INVALID_CURRENCY', '貨幣代碼需為 3 位大寫字母', currency));
  } else if (!isKnownCurrency(currency)) {
    warnings.push(createError('original_currency', 'UNKNOWN_CURRENCY', `未知貨幣代碼: ${currency}`, currency));
    parsed.original_currency = currency;
  } else {
    parsed.original_currency = currency;
  }

  // amount（主單位字串 / 數字）
  const rawAmount = form.original_amount ?? form.amount;
  if (rawAmount === undefined || rawAmount === null || rawAmount === '') {
    errors.push(createError('original_amount_minor', 'MISSING_AMOUNT', '金額必填'));
  } else if (parsed.original_currency) {
    const minor = parseAmountMajorToMinor(rawAmount, parsed.original_currency);
    if (minor === null) {
      errors.push(createError('original_amount_minor', 'INVALID_AMOUNT', '金額格式無效', rawAmount));
    } else if (!isValidAmountMinor(minor, { allowZero: true, max: limits.maxAmountMinor })) {
      errors.push(createError('original_amount_minor', 'INVALID_AMOUNT', '金額超出範圍或為負數', rawAmount));
    } else {
      parsed.original_amount_minor = minor;
    }
  }

  // exchange rate（可選；若填需為正數）
  if (form.exchange_rate !== undefined && form.exchange_rate !== null && form.exchange_rate !== '') {
    const rate = Number(form.exchange_rate);
    if (!isValidExchangeRate(rate)) {
      errors.push(createError('exchange_rate', 'INVALID_RATE', '匯率需為正數', form.exchange_rate));
    } else {
      parsed.exchange_rate = rate;
    }
  }

  // category / subcategory
  if (requireCategory && !form.category) {
    errors.push(createError('category', 'MISSING_CATEGORY', '分類必填', form.category));
  } else if (form.category && parsed.type && !isValidCategory(parsed.type, form.category, { categoryTrees })) {
    warnings.push(createError('category', 'UNKNOWN_CATEGORY', `非預設分類: ${form.category}`, form.category));
  }
  if (form.category) parsed.category = String(form.category).trim();
  if (form.subcategory) {
    if (parsed.category && parsed.type && !isValidSubcategory(parsed.type, parsed.category, form.subcategory, { categoryTrees })) {
      warnings.push(createError('subcategory', 'UNKNOWN_SUBCATEGORY', `子分類「${form.subcategory}」不在「${parsed.category}」下`, form.subcategory));
    }
    parsed.subcategory = String(form.subcategory).trim();
  }

  // note / order_id / url
  if (form.note && !isWithinLength(form.note, limits.maxNoteLength)) {
    errors.push(createError('note', 'NOTE_TOO_LONG', `備註不可超過 ${limits.maxNoteLength} 字`, form.note));
  } else if (form.note) {
    parsed.note = String(form.note).trim();
  }

  if (form.order_id && !isWithinLength(form.order_id, limits.maxOrderIdLength)) {
    errors.push(createError('order_id', 'ORDER_ID_TOO_LONG', `訂單編號不可超過 ${limits.maxOrderIdLength} 字`, form.order_id));
  } else if (form.order_id) {
    parsed.order_id = String(form.order_id).trim();
  }

  if (form.product_url && !isValidHttpUrl(form.product_url)) {
    errors.push(createError('product_url', 'INVALID_URL', '商品連結必須是有效的 http(s) URL', form.product_url));
  } else if (form.product_url) {
    parsed.product_url = String(form.product_url).trim();
  }

  // quantity / shipping
  if (form.quantity !== undefined && form.quantity !== null && form.quantity !== '') {
    const qty = Number(form.quantity);
    if (!isInteger(qty) || qty < 1) {
      errors.push(createError('quantity', 'INVALID_QUANTITY', '數量必須是大於或等於 1 的整數', form.quantity));
    } else {
      parsed.quantity = qty;
    }
  }

  if (form.shipping_fee !== undefined && form.shipping_fee !== null && form.shipping_fee !== '') {
    const shippingMajor = Number(form.shipping_fee);
    if (!Number.isFinite(shippingMajor) || shippingMajor < 0) {
      errors.push(createError('shipping_fee_minor', 'INVALID_SHIPPING', '運費需為非負數', form.shipping_fee));
    } else if (parsed.original_currency) {
      parsed.shipping_fee_minor = Math.round(shippingMajor * getMinorFactor(parsed.original_currency));
    }
  }

  parsed.base_currency = baseCurrency;

  return {
    ...createResult(errors, warnings),
    parsed,
  };
}

/* ---------- 13. 掛載到 window ---------- */
if (typeof window !== 'undefined') {
  window.AppValidators = Object.assign(window.AppValidators || {}, {
    VALIDATOR_VERSION,
    LIMITS,
    REGEX,
    TRANSACTION_TYPES,
    CHANNELS,
    PLATFORMS,
    ZERO_DECIMAL_CURRENCIES,
    KNOWN_CURRENCIES,
    KNOWN_COUNTRIES,
    DEFAULT_EXPENSE_CATEGORIES,
    DEFAULT_INCOME_CATEGORIES,
    DEFAULT_CATEGORY_TREES,
    EXPORT_DATA_KEYS,

    createError,
    createResult,
    mergeResults,
    groupErrorsByField,
    firstError,
    formatErrorMessages,

    isEmpty,
    isNonEmptyString,
    isPlainObject,
    isArray,
    isFiniteNumber,
    isInteger,
    isWithinLength,
    isValidHttpUrl,

    isISODate,
    isMonthKey,
    isYearKey,
    isISODateTime,
    isUUID,
    isValidIdValue,

    getMinorUnit,
    getMinorFactor,
    isValidAmountMinor,
    parseAmountMajorToMinor,
    isValidAmountMajor,
    isValidExchangeRate,

    isValidTransactionType,
    isValidChannel,
    isValidPlatform,
    isValidPlatformForChannel,
    isValidCurrencyCode,
    isKnownCurrency,
    isValidCountryCode,
    isKnownCountry,

    getCategoryTree,
    isValidCategory,
    isValidSubcategory,

    validateTransaction,
    validatePriceObservation,
    validateProduct,
    validateStore,
    validateExchangeRate,
    validateSettings,
    validateExportEnvelope,
    validateTransactionForm,
  });
}

/* ---------- 14. 預設匯出 ---------- */
export default {
  VALIDATOR_VERSION,
  LIMITS,
  REGEX,
  TRANSACTION_TYPES,
  CHANNELS,
  PLATFORMS,
  ZERO_DECIMAL_CURRENCIES,
  KNOWN_CURRENCIES,
  KNOWN_COUNTRIES,
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
  DEFAULT_CATEGORY_TREES,
  EXPORT_DATA_KEYS,

  createError,
  createResult,
  mergeResults,
  groupErrorsByField,
  firstError,
  formatErrorMessages,

  isEmpty,
  isNonEmptyString,
  isPlainObject,
  isArray,
  isFiniteNumber,
  isInteger,
  isWithinLength,
  isValidHttpUrl,

  isISODate,
  isMonthKey,
  isYearKey,
  isISODateTime,
  isUUID,
  isValidIdValue,

  getMinorUnit,
  getMinorFactor,
  isValidAmountMinor,
  parseAmountMajorToMinor,
  isValidAmountMajor,
  isValidExchangeRate,

  isValidTransactionType,
  isValidChannel,
  isValidPlatform,
  isValidPlatformForChannel,
  isValidCurrencyCode,
  isKnownCurrency,
  isValidCountryCode,
  isKnownCountry,

  getCategoryTree,
  isValidCategory,
  isValidSubcategory,

  validateTransaction,
  validatePriceObservation,
  validateProduct,
  validateStore,
  validateExchangeRate,
  validateSettings,
  validateExportEnvelope,
  validateTransactionForm,
};
