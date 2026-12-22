/* =========================================================
 * src/domain/models.js — 領域模型（方案一）
 * ---------------------------------------------------------
 * 職責：
 *   1. 定義領域模型類別：
 *        TransactionModel
 *        PriceObservationModel
 *        ProductModel
 *        StoreModel
 *        CountryModel
 *        ExchangeRateModel
 *        SettingModel / MetaModel
 *        ExportBundleModel
 *   2. 定義支出 / 收入兩級分類樹（餐飲、居住、交通、購物、休閒娛樂、其他等）
 *   3. 欄位正規化：
 *        - 日期 → ISO YYYY-MM-DD，自動推導 month_key / year_key
 *        - 金額 → 整數最小單位；支援傳入主單位或最小單位
 *        - 原幣 + 匯率 + HKD 基準幣三層計算
 *        - 渠道 / 平台聯動：線下鎖定 offline，網購不可選 offline
 *        - 線下顯示不重複（只顯示「線下」，不是「線下 · 線下」）
 *        - 分類顯示：餐飲 · 三餐
 *   4. 模型方法：softDelete、restore、touch、clone、toRecord、toJSON
 *   5. 顯示 helper：格式化原幣 / HKD / 顯示幣、 signed 金額、分類標籤
 *   6. 驗證：validateTransaction、validatePriceObservation 等
 *   7. 篩選與摘要：matchesTransactionFilter、summarizeTransactions、
 *      summarizeByCategory、matchesPriceFilter
 *
 * 與其他模組關係：
 *   - money.js：金額換算與格式化
 *   - constants.js：枚舉、平台/國家/幣種標籤
 *   - schema.js：deriveDateKeys、倉庫名稱
 *   - 本檔同時掛載 window.AppModels，供自包含 HTML 使用
 *
 * 注意：
 *   - 所有持久化欄位使用 snake_case，與 IndexedDB 完全相容。
 *   - 類別實例的資料欄位為自有屬性，可直接結構化克隆寫入 IndexedDB。
 *   - 從 IndexedDB 讀出的普通物件請用 *.fromRecord(row) 還原 getter。
 * ========================================================= */

import {
  BASE_CURRENCY,
  DEFAULT_RATES_TO_HKD,
  MINOR_UNITS,
  MONEY_LIMITS,
  toMinor,
  fromMinor,
  getMinorUnit,
  getRateToHKD,
  convertToBaseMinor,
  convertBaseToDisplayMinor,
  toDisplayMinor as moneyToDisplayMinor,
  formatMoney,
  formatSignedMoney,
  percentDiff,
  parseAmountToMinor,
} from './money.js';

import {
  TRANSACTION_TYPE,
  CHANNEL,
  PLATFORM,
  TRANSACTION_TYPE_LABEL,
  CHANNEL_LABEL,
  getPlatformLabel,
  getPlatformChannel,
  isOnlinePlatform,
  isOfflinePlatform,
  getCountryName,
  getCurrencyName,
  getCurrencySymbol,
  getCurrencyMinorUnit,
  REGEX,
  ERROR_CODES,
} from '../config/constants.js';

import { deriveDateKeys } from '../db/schema.js';

/* ---------- 模型版本 ---------- */
export const MODELS_VERSION = '1.0.0';

/* ---------- 預設分類樹（兩級） ---------- */
export const EXPENSE_CATEGORY_TREE = Object.freeze({
  '餐飲': Object.freeze(['三餐', '外賣', '零食', '飲料', '買菜']),
  '居住': Object.freeze(['房租/房貸', '水電燃氣', '物業', '網絡']),
  '交通': Object.freeze(['公交地鐵', '打車', '油費', '停車', '維修']),
  '購物': Object.freeze(['日用品', '服飾', '數碼', '家居']),
  '休閒娛樂': Object.freeze(['電影', '遊戲', '旅行', '聚會', '訂閱服務']),
  '其他': Object.freeze(['醫療', '教育', '人情', '保險', '手續費']),
});

export const INCOME_CATEGORY_TREE = Object.freeze({
  '薪資': Object.freeze(['月薪', '獎金', '加班費']),
  '投資': Object.freeze(['股息', '利息', '資本利得']),
  '其他收入': Object.freeze(['兼職', '退款', '人情', '其他']),
});

export const CATEGORY_TREES = Object.freeze({
  expense: EXPENSE_CATEGORY_TREE,
  income: INCOME_CATEGORY_TREE,
});

export const UNCATEGORIZED_LABEL = '未分類';

/* ---------- 通用工具 ---------- */
export function generateUUID() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function nowISO() {
  return new Date().toISOString();
}

export function todayISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function toNumberOrNull(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function toStringSafe(v, fallback = '') {
  if (v === null || v === undefined) return fallback;
  return String(v);
}

/**
 * 正規化日期為 YYYY-MM-DD
 * 支援 YYYY-MM-DD、YYYY/M/D、YYYY.M.D，也接受 Date 實例。
 * 無效值回傳原字串 trim（讓驗證能抓到錯誤）。
 */
export function normalizeDate(value, fallback = '') {
  if (value === null || value === undefined || value === '') return fallback;

  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return fallback;
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, '0');
    const d = String(value.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  const s = String(value).trim();
  if (!s) return fallback;

  const m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) {
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    const candidate = `${m[1]}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const dt = new Date(`${candidate}T00:00:00`);
    if (
      !Number.isNaN(dt.getTime()) &&
      dt.getFullYear() === y &&
      dt.getMonth() + 1 === mo &&
      dt.getDate() === d
    ) {
      return candidate;
    }
  }

  if (REGEX.ISO_DATE.test(s)) return s;
  return s;
}

export function isValidISODate(value) {
  if (typeof value !== 'string' || !REGEX.ISO_DATE.test(value)) return false;
  const dt = new Date(`${value}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return false;
  const [y, m, d] = value.split('-').map(Number);
  return dt.getFullYear() === y && dt.getMonth() + 1 === m && dt.getDate() === d;
}

/* ---------- 分類 helper ---------- */
export function getCategoryTree(type = TRANSACTION_TYPE.EXPENSE) {
  return CATEGORY_TREES[type] || EXPENSE_CATEGORY_TREE;
}

export function getAllCategories(type = TRANSACTION_TYPE.EXPENSE) {
  return Object.keys(getCategoryTree(type));
}

export function getSubcategories(type, category) {
  const tree = getCategoryTree(type);
  return tree[category] ? Array.from(tree[category]) : [];
}

export function isValidCategory(type, category) {
  if (!category) return false;
  return Object.prototype.hasOwnProperty.call(getCategoryTree(type), category);
}

export function isValidSubcategory(type, category, subcategory) {
  if (!subcategory) return true;
  const subs = getSubcategories(type, category);
  return subs.includes(subcategory);
}

/* ---------- 金額欄位建構 ---------- */
function resolveMoneyFields(overrides = {}, rates = DEFAULT_RATES_TO_HKD) {
  const baseCurrency = overrides.base_currency || BASE_CURRENCY;
  const originalCurrency = (
    overrides.original_currency ||
    overrides.currency ||
    baseCurrency
  );

  let originalMinor = null;

  const origMinorNum = toNumberOrNull(overrides.original_amount_minor);
  const amountMinorNum = toNumberOrNull(overrides.amount_minor);
  const origMajorNum = toNumberOrNull(overrides.original_amount);
  const amountMajorNum = toNumberOrNull(overrides.amount);

  if (origMinorNum !== null) {
    originalMinor = Math.round(origMinorNum);
  } else if (amountMinorNum !== null) {
    originalMinor = Math.round(amountMinorNum);
  } else if (origMajorNum !== null) {
    originalMinor = toMinor(origMajorNum, originalCurrency, MINOR_UNITS);
  } else if (amountMajorNum !== null) {
    originalMinor = toMinor(amountMajorNum, originalCurrency, MINOR_UNITS);
  } else if (overrides.base_amount_minor !== undefined && !overrides.original_currency) {
    // 只有基準幣金額且沒指定原幣：視為原幣＝基準幣
    originalMinor = Math.round(Number(overrides.base_amount_minor) || 0);
  } else {
    originalMinor = 0;
  }

  if (!Number.isFinite(originalMinor)) originalMinor = 0;

  // 匯率
  let exchangeRate = null;
  const rateNum = toNumberOrNull(overrides.exchange_rate);
  if (rateNum !== null && rateNum > 0) {
    exchangeRate = rateNum;
  } else if (originalCurrency === baseCurrency) {
    exchangeRate = 1;
  } else {
    exchangeRate = getRateToHKD(originalCurrency, rates, 1);
  }

  // 基準幣金額
  let baseAmountMinor;
  const baseMinorNum = toNumberOrNull(overrides.base_amount_minor);
  if (baseMinorNum !== null && !overrides._recalculateBase) {
    baseAmountMinor = Math.round(baseMinorNum);
  } else {
    baseAmountMinor = convertToBaseMinor(originalMinor, originalCurrency, exchangeRate, {
      minorUnits: MINOR_UNITS,
      baseCurrency,
    });
  }

  const date = overrides.date || '';
  const exchangeRateDate = overrides.exchange_rate_date || date;

  return {
    original_currency: originalCurrency,
    original_amount_minor: originalMinor,
    exchange_rate: exchangeRate,
    exchange_rate_date: exchangeRateDate,
    base_currency: baseCurrency,
    base_amount_minor: baseAmountMinor,
  };
}

/* ---------- 渠道 / 平台正規化 ---------- */
function resolveChannelPlatform(overrides = {}) {
  let channel = String(overrides.channel || '').trim();
  let platform = String(overrides.platform || '').trim();

  // 相容別名
  if (platform === 'online') platform = 'taobao';

  if (channel !== CHANNEL.OFFLINE && channel !== CHANNEL.ONLINE) {
    if (platform && platform !== CHANNEL.OFFLINE) {
      channel = CHANNEL.ONLINE;
    } else {
      channel = CHANNEL.OFFLINE;
    }
  }

  if (channel === CHANNEL.OFFLINE) {
    platform = PLATFORM.OFFLINE;
  } else {
    if (!platform || platform === PLATFORM.OFFLINE) {
      platform = PLATFORM.TAOBAO;
    }
  }

  return { channel, platform };
}

/* =========================================================
 * 1. TransactionModel
 * ========================================================= */
export class TransactionModel {
  constructor(overrides = {}) {
    const now = nowISO();

    const rawDate = overrides.date === undefined ? todayISO() : overrides.date;
    const date = normalizeDate(rawDate, '');
    const keys = deriveDateKeys(date);

    const type = overrides.type === TRANSACTION_TYPE.INCOME
      ? TRANSACTION_TYPE.INCOME
      : TRANSACTION_TYPE.EXPENSE;

    const { channel, platform } = resolveChannelPlatform(overrides);

    const money = resolveMoneyFields(overrides, overrides.rates || DEFAULT_RATES_TO_HKD);

    const shippingMinorNum = toNumberOrNull(overrides.shipping_fee_minor);
    const shippingMajorNum = toNumberOrNull(overrides.shipping_fee);
    let shippingFeeMinor = 0;
    if (shippingMinorNum !== null) {
      shippingFeeMinor = Math.max(0, Math.round(shippingMinorNum));
    } else if (shippingMajorNum !== null) {
      shippingFeeMinor = Math.max(0, toMinor(shippingMajorNum, money.original_currency, MINOR_UNITS));
    }

    const qtyNum = toNumberOrNull(overrides.quantity);
    const quantity = qtyNum !== null && qtyNum >= 1 ? Math.floor(qtyNum) : 1;

    let deletedAt = overrides.deleted_at ?? null;
    if (deletedAt === null && (overrides.deleted === true || overrides.is_deleted === true)) {
      deletedAt = now;
    }

    // 所有持久化欄位都設為自有屬性，確保 IndexedDB structured clone 正常
    this.id = overrides.id || generateUUID();
    this.date = date;
    this.month_key = overrides.month_key || keys.month_key;
    this.year_key = overrides.year_key || keys.year_key;

    this.type = type;
    this.category = toStringSafe(overrides.category).trim();
    this.subcategory = toStringSafe(overrides.subcategory).trim();

    this.channel = channel;
    this.platform = platform;

    this.store_name = toStringSafe(
      overrides.store_name ?? overrides.store
    ).trim();
    this.product_name = toStringSafe(
      overrides.product_name ?? overrides.product
    ).trim();
    this.order_id = toStringSafe(overrides.order_id).trim();
    this.product_url = toStringSafe(overrides.product_url ?? overrides.url).trim();
    this.note = toStringSafe(overrides.note ?? overrides.remark).trim();

    this.original_currency = money.original_currency;
    this.original_amount_minor = money.original_amount_minor;
    this.exchange_rate = money.exchange_rate;
    this.exchange_rate_date = money.exchange_rate_date;
    this.base_currency = money.base_currency;
    this.base_amount_minor = money.base_amount_minor;

    this.shipping_fee_minor = shippingFeeMinor;
    this.quantity = quantity;

    this.created_at = overrides.created_at || now;
    this.updated_at = overrides.updated_at || now;
    this.deleted_at = deletedAt;
  }

  /* ----- getters ----- */
  get isIncome() { return this.type === TRANSACTION_TYPE.INCOME; }
  get isExpense() { return this.type === TRANSACTION_TYPE.EXPENSE; }
  get isDeleted() { return !!this.deleted_at; }
  get isActive() { return !this.deleted_at; }

  get isOnline() {
    return this.channel === CHANNEL.ONLINE ||
      (!!this.platform && this.platform !== PLATFORM.OFFLINE);
  }
  get isOffline() { return !this.isOnline; }

  get typeLabel() {
    return TRANSACTION_TYPE_LABEL[this.type] || this.type || '—';
  }

  get channelLabel() {
    return this.isOnline ? '網購' : '線下';
  }

  get platformLabel() {
    if (this.isOffline) return '線下';
    return getPlatformLabel(this.platform);
  }

  /**
   * 列表顯示用渠道文字：
   *   線下 → "線下"
   *   網購 · 淘寶 → "網購 · 淘寶"
   *   其他網購 → "網購 · 其他網購"
   */
  get channelDisplay() {
    if (!this.isOnline) return '線下';
    const label = getPlatformLabel(this.platform);
    if (!label || label === '線下' || label === '網購') return '網購';
    return `網購 · ${label}`;
  }

  get categoryLabel() {
    return this.category || UNCATEGORIZED_LABEL;
  }

  get subcategoryLabel() {
    return this.subcategory || '';
  }

  get categoryDisplay() {
    return this.subcategory
      ? `${this.categoryLabel} · ${this.subcategory}`
      : this.categoryLabel;
  }

  get signedOriginalMinor() {
    const v = Math.abs(Number(this.original_amount_minor) || 0);
    return this.isIncome ? v : -v;
  }

  get signedBaseMinor() {
    const v = Math.abs(Number(this.base_amount_minor) || 0);
    return this.isIncome ? v : -v;
  }

  get formattedOriginal() {
    return formatMoney(this.original_amount_minor, this.original_currency);
  }

  get formattedBase() {
    return formatMoney(this.base_amount_minor, this.base_currency || BASE_CURRENCY);
  }

  get formattedSignedOriginal() {
    return formatSignedMoney(this.signedOriginalMinor, this.original_currency);
  }

  get formattedSignedBase() {
    return formatSignedMoney(this.signedBaseMinor, this.base_currency || BASE_CURRENCY);
  }

  get rateDisplay() {
    const r = Number(this.exchange_rate);
    if (!Number.isFinite(r)) return '—';
    return r.toFixed(4).replace(/0+$/, '').replace(/\.$/, '');
  }

  /* ----- 顯示幣折算 ----- */
  toDisplayMinor(displayCurrency = BASE_CURRENCY, rates = DEFAULT_RATES_TO_HKD) {
    return moneyToDisplayMinor(this, displayCurrency, { rates, minorUnits: MINOR_UNITS });
  }

  formatDisplay(displayCurrency = BASE_CURRENCY, rates = DEFAULT_RATES_TO_HKD) {
    return formatMoney(this.toDisplayMinor(displayCurrency, rates), displayCurrency);
  }

  /* ----- 狀態變更 ----- */
  softDelete(at = nowISO()) {
    this.deleted_at = at;
    this.updated_at = at;
    return this;
  }

  restore() {
    this.deleted_at = null;
    this.updated_at = nowISO();
    return this;
  }

  touch() {
    this.updated_at = nowISO();
    return this;
  }

  /* ----- 序列化 ----- */
  toRecord() {
    return {
      id: this.id,
      date: this.date,
      month_key: this.month_key,
      year_key: this.year_key,
      type: this.type,
      category: this.category,
      subcategory: this.subcategory,
      channel: this.channel,
      platform: this.platform,
      store_name: this.store_name,
      product_name: this.product_name,
      order_id: this.order_id,
      product_url: this.product_url,
      note: this.note,
      original_currency: this.original_currency,
      original_amount_minor: this.original_amount_minor,
      exchange_rate: this.exchange_rate,
      exchange_rate_date: this.exchange_rate_date,
      base_currency: this.base_currency,
      base_amount_minor: this.base_amount_minor,
      shipping_fee_minor: this.shipping_fee_minor,
      quantity: this.quantity,
      created_at: this.created_at,
      updated_at: this.updated_at,
      deleted_at: this.deleted_at,
    };
  }

  toJSON() {
    return this.toRecord();
  }

  clone(overrides = {}) {
    return new TransactionModel({ ...this.toRecord(), ...overrides });
  }

  /* ----- 靜態工廠 ----- */
  static create(overrides = {}, rates) {
    if (rates) {
      return new TransactionModel({ ...overrides, rates });
    }
    return new TransactionModel(overrides);
  }

  static fromRecord(record) {
    return new TransactionModel(record || {});
  }

  static fromForm(form = {}, rates = DEFAULT_RATES_TO_HKD) {
    return new TransactionModel({
      ...form,
      date: form.date || todayISO(),
      rates,
    });
  }

  static validate(input) {
    const tx = input instanceof TransactionModel
      ? input.toRecord()
      : new TransactionModel(input || {}).toRecord();

    const errors = [];
    const warnings = [];

    if (!tx.date || !isValidISODate(tx.date)) {
      errors.push({ code: 'INVALID_DATE', field: 'date', message: '日期格式需為 YYYY-MM-DD' });
    }
    if (!tx.store_name) {
      errors.push({ code: 'MISSING_STORE', field: 'store_name', message: '店名必填' });
    }
    if (tx.type !== TRANSACTION_TYPE.INCOME && tx.type !== TRANSACTION_TYPE.EXPENSE) {
      errors.push({ code: 'INVALID_TYPE', field: 'type', message: '類型只能是 income 或 expense' });
    }
    if (!tx.original_currency) {
      errors.push({ code: 'INVALID_CURRENCY', field: 'original_currency', message: '貨幣必填' });
    } else if (MINOR_UNITS[tx.original_currency] === undefined) {
      warnings.push({ code: 'UNKNOWN_CURRENCY', field: 'original_currency', message: `未知貨幣代碼: ${tx.original_currency}` });
    }
    if (!Number.isInteger(tx.original_amount_minor) || tx.original_amount_minor < 0) {
      errors.push({ code: 'INVALID_AMOUNT', field: 'original_amount_minor', message: '金額需為非負整數最小單位' });
    } else if (tx.original_amount_minor > MONEY_LIMITS.maxAmountMinor) {
      errors.push({ code: 'AMOUNT_TOO_LARGE', field: 'original_amount_minor', message: '金額超過上限' });
    }
    if (!Number.isFinite(tx.exchange_rate) || tx.exchange_rate <= 0) {
      errors.push({ code: 'INVALID_RATE', field: 'exchange_rate', message: '匯率需大於 0' });
    }
    if (!Number.isInteger(tx.base_amount_minor) || tx.base_amount_minor < 0) {
      errors.push({ code: 'INVALID_BASE_AMOUNT', field: 'base_amount_minor', message: 'HKD 折算金額需為非負整數' });
    }
    if (tx.channel === CHANNEL.OFFLINE && tx.platform !== PLATFORM.OFFLINE) {
      errors.push({ code: 'INVALID_PLATFORM', field: 'platform', message: '線下交易的平台必須是 offline' });
    }
    if (tx.channel === CHANNEL.ONLINE && tx.platform === PLATFORM.OFFLINE) {
      errors.push({ code: 'INVALID_PLATFORM', field: 'platform', message: '網購交易不可使用 offline 平台' });
    }

    if (!tx.category) {
      warnings.push({ code: 'MISSING_CATEGORY', field: 'category', message: '未填分類，列表會顯示「未分類」' });
    } else if (tx.type === TRANSACTION_TYPE.EXPENSE && !isValidCategory('expense', tx.category)) {
      warnings.push({ code: 'UNKNOWN_CATEGORY', field: 'category', message: `非預設支出分類: ${tx.category}` });
    } else if (tx.type === TRANSACTION_TYPE.INCOME && !isValidCategory('income', tx.category)) {
      warnings.push({ code: 'UNKNOWN_CATEGORY', field: 'category', message: `非預設收入分類: ${tx.category}` });
    }

    if (tx.subcategory && tx.category && !isValidSubcategory(tx.type, tx.category, tx.subcategory)) {
      warnings.push({ code: 'UNKNOWN_SUBCATEGORY', field: 'subcategory', message: `子分類「${tx.subcategory}」不在「${tx.category}」下` });
    }

    if (tx.date && isValidISODate(tx.date)) {
      const year = Number(tx.date.slice(0, 4));
      if (year < 2000 || year > 2100) {
        warnings.push({ code: 'YEAR_OUT_OF_RANGE', field: 'date', message: '年份超出 2000–2100' });
      }
    }

    return { ok: errors.length === 0, errors, warnings };
  }
}

/* =========================================================
 * 2. PriceObservationModel
 * ========================================================= */
export class PriceObservationModel {
  constructor(overrides = {}) {
    const now = nowISO();

    const rawDate = overrides.date === undefined ? todayISO() : overrides.date;
    const date = normalizeDate(rawDate, '');
    const keys = deriveDateKeys(date);

    const money = resolveMoneyFields(overrides, overrides.rates || DEFAULT_RATES_TO_HKD);

    const productName = toStringSafe(
      overrides.product_name ?? overrides.product
    ).trim();
    const productSpec = toStringSafe(
      overrides.product_spec ?? overrides.spec
    ).trim();
    const productUnit = toStringSafe(
      overrides.product_unit ?? overrides.unit
    ).trim();

    const storeName = toStringSafe(
      overrides.store_name ?? overrides.store
    ).trim();

    const countryCode = toStringSafe(
      overrides.country_code ?? overrides.country,
      'HK'
    ).trim().toUpperCase() || 'HK';

    let deletedAt = overrides.deleted_at ?? null;
    if (deletedAt === null && (overrides.deleted === true || overrides.is_deleted === true)) {
      deletedAt = now;
    }

    this.id = overrides.id || generateUUID();
    this.date = date;
    this.month_key = overrides.month_key || keys.month_key;
    this.year_key = overrides.year_key || keys.year_key;

    this.product_id = toStringSafe(overrides.product_id).trim();
    this.product_name = productName;
    this.product_spec = productSpec;
    this.product_unit = productUnit;

    this.store_id = toStringSafe(overrides.store_id).trim();
    this.store_name = storeName;
    this.country_code = countryCode;

    this.original_currency = money.original_currency;
    this.original_amount_minor = money.original_amount_minor;
    this.exchange_rate = money.exchange_rate;
    this.exchange_rate_date = money.exchange_rate_date;
    this.base_currency = money.base_currency;
    this.base_amount_minor = money.base_amount_minor;

    this.note = toStringSafe(overrides.note ?? overrides.remark).trim();

    this.created_at = overrides.created_at || now;
    this.updated_at = overrides.updated_at || now;
    this.deleted_at = deletedAt;
  }

  get isDeleted() { return !!this.deleted_at; }
  get isActive() { return !this.deleted_at; }

  get productKey() {
    return [this.product_name, this.product_spec, this.product_unit].join('|');
  }

  get specUnitLabel() {
    return [this.product_spec, this.product_unit].filter(Boolean).join(' / ');
  }

  get countryLabel() {
    return getCountryName(this.country_code);
  }

  get formattedOriginal() {
    return formatMoney(this.original_amount_minor, this.original_currency);
  }

  get formattedBase() {
    return formatMoney(this.base_amount_minor, this.base_currency || BASE_CURRENCY);
  }

  get rateDisplay() {
    const r = Number(this.exchange_rate);
    if (!Number.isFinite(r)) return '—';
    return r.toFixed(4).replace(/0+$/, '').replace(/\.$/, '');
  }

  toDisplayMinor(displayCurrency = BASE_CURRENCY, rates = DEFAULT_RATES_TO_HKD) {
    return moneyToDisplayMinor(this, displayCurrency, { rates, minorUnits: MINOR_UNITS });
  }

  formatDisplay(displayCurrency = BASE_CURRENCY, rates = DEFAULT_RATES_TO_HKD) {
    return formatMoney(this.toDisplayMinor(displayCurrency, rates), displayCurrency);
  }

  softDelete(at = nowISO()) {
    this.deleted_at = at;
    this.updated_at = at;
    return this;
  }

  restore() {
    this.deleted_at = null;
    this.updated_at = nowISO();
    return this;
  }

  touch() {
    this.updated_at = nowISO();
    return this;
  }

  toRecord() {
    return {
      id: this.id,
      date: this.date,
      month_key: this.month_key,
      year_key: this.year_key,
      product_id: this.product_id,
      product_name: this.product_name,
      product_spec: this.product_spec,
      product_unit: this.product_unit,
      store_id: this.store_id,
      store_name: this.store_name,
      country_code: this.country_code,
      original_currency: this.original_currency,
      original_amount_minor: this.original_amount_minor,
      exchange_rate: this.exchange_rate,
      exchange_rate_date: this.exchange_rate_date,
      base_currency: this.base_currency,
      base_amount_minor: this.base_amount_minor,
      note: this.note,
      created_at: this.created_at,
      updated_at: this.updated_at,
      deleted_at: this.deleted_at,
    };
  }

  toJSON() {
    return this.toRecord();
  }

  clone(overrides = {}) {
    return new PriceObservationModel({ ...this.toRecord(), ...overrides });
  }

  static create(overrides = {}, rates) {
    if (rates) return new PriceObservationModel({ ...overrides, rates });
    return new PriceObservationModel(overrides);
  }

  static fromRecord(record) {
    return new PriceObservationModel(record || {});
  }

  static validate(input) {
    const obs = input instanceof PriceObservationModel
      ? input.toRecord()
      : new PriceObservationModel(input || {}).toRecord();

    const errors = [];
    const warnings = [];

    if (!obs.date || !isValidISODate(obs.date)) {
      errors.push({ code: 'INVALID_DATE', field: 'date', message: '日期格式需為 YYYY-MM-DD' });
    }
    if (!obs.product_name) {
      errors.push({ code: 'MISSING_PRODUCT', field: 'product_name', message: '商品名稱必填' });
    }
    if (!obs.store_name) {
      errors.push({ code: 'MISSING_STORE', field: 'store_name', message: '店名必填' });
    }
    if (!obs.country_code) {
      errors.push({ code: 'MISSING_COUNTRY', field: 'country_code', message: '國家/地區必填' });
    }
    if (!obs.original_currency) {
      errors.push({ code: 'INVALID_CURRENCY', field: 'original_currency', message: '貨幣必填' });
    }
    if (!Number.isInteger(obs.original_amount_minor) || obs.original_amount_minor < 0) {
      errors.push({ code: 'INVALID_AMOUNT', field: 'original_amount_minor', message: '價格需為非負整數最小單位' });
    }
    if (!Number.isFinite(obs.exchange_rate) || obs.exchange_rate <= 0) {
      errors.push({ code: 'INVALID_RATE', field: 'exchange_rate', message: '匯率需大於 0' });
    }
    if (!Number.isInteger(obs.base_amount_minor) || obs.base_amount_minor < 0) {
      errors.push({ code: 'INVALID_BASE_AMOUNT', field: 'base_amount_minor', message: 'HKD 折算金額需為非負整數' });
    }

    if (!obs.product_spec && !obs.product_unit) {
      warnings.push({ code: 'MISSING_SPEC_UNIT', field: 'product_spec', message: '未填規格/單位，跨包裝比較可能不準確' });
    }

    return { ok: errors.length === 0, errors, warnings };
  }
}

/* =========================================================
 * 3. ProductModel
 * ========================================================= */
export class ProductModel {
  constructor(overrides = {}) {
    const now = nowISO();
    this.id = overrides.id || generateUUID();
    this.name = toStringSafe(overrides.name ?? overrides.product_name).trim();
    this.spec = toStringSafe(overrides.spec ?? overrides.product_spec).trim();
    this.unit = toStringSafe(overrides.unit ?? overrides.product_unit).trim();
    this.category = toStringSafe(overrides.category).trim();
    this.created_at = overrides.created_at || now;
    this.updated_at = overrides.updated_at || now;
  }

  get uniqueKey() {
    return [this.name, this.spec, this.unit].join('|');
  }

  get displayLabel() {
    const suffix = [this.spec, this.unit].filter(Boolean).join(' / ');
    return suffix ? `${this.name}（${suffix}）` : this.name;
  }

  get isValid() {
    return !!this.name;
  }

  touch() {
    this.updated_at = nowISO();
    return this;
  }

  toRecord() {
    return {
      id: this.id,
      name: this.name,
      spec: this.spec,
      unit: this.unit,
      category: this.category,
      created_at: this.created_at,
      updated_at: this.updated_at,
    };
  }

  toJSON() {
    return this.toRecord();
  }

  clone(overrides = {}) {
    return new ProductModel({ ...this.toRecord(), ...overrides });
  }

  static create(overrides = {}) {
    return new ProductModel(overrides);
  }

  static fromRecord(record) {
    return new ProductModel(record || {});
  }

  static findMatch(list, name, spec = '', unit = '') {
    const n = toStringSafe(name).trim();
    const s = toStringSafe(spec).trim();
    const u = toStringSafe(unit).trim();
    return (list || []).find((item) => {
      const p = item instanceof ProductModel ? item : new ProductModel(item);
      return p.name === n && p.spec === s && p.unit === u;
    }) || null;
  }

  static validate(input) {
    const p = input instanceof ProductModel ? input.toRecord() : new ProductModel(input || {}).toRecord();
    const errors = [];
    if (!p.name) errors.push({ code: 'MISSING_NAME', field: 'name', message: '商品名稱必填' });
    return { ok: errors.length === 0, errors, warnings: [] };
  }
}

/* =========================================================
 * 4. StoreModel
 * ========================================================= */
export class StoreModel {
  constructor(overrides = {}) {
    const now = nowISO();
    this.id = overrides.id || generateUUID();
    this.name = toStringSafe(overrides.name ?? overrides.store_name).trim();
    this.country_code = toStringSafe(
      overrides.country_code ?? overrides.country,
      'HK'
    ).trim().toUpperCase() || 'HK';
    this.created_at = overrides.created_at || now;
    this.updated_at = overrides.updated_at || now;
  }

  get uniqueKey() {
    return `${this.name}|${this.country_code}`;
  }

  get countryLabel() {
    return getCountryName(this.country_code);
  }

  get displayLabel() {
    return this.name ? `${this.name} · ${this.countryLabel}` : this.countryLabel;
  }

  get isValid() {
    return !!this.name && !!this.country_code;
  }

  touch() {
    this.updated_at = nowISO();
    return this;
  }

  toRecord() {
    return {
      id: this.id,
      name: this.name,
      country_code: this.country_code,
      created_at: this.created_at,
      updated_at: this.updated_at,
    };
  }

  toJSON() {
    return this.toRecord();
  }

  clone(overrides = {}) {
    return new StoreModel({ ...this.toRecord(), ...overrides });
  }

  static create(overrides = {}) {
    return new StoreModel(overrides);
  }

  static fromRecord(record) {
    return new StoreModel(record || {});
  }

  static findMatch(list, name, countryCode = 'HK') {
    const n = toStringSafe(name).trim();
    const c = toStringSafe(countryCode, 'HK').trim().toUpperCase();
    return (list || []).find((item) => {
      const s = item instanceof StoreModel ? item : new StoreModel(item);
      return s.name === n && s.country_code === c;
    }) || null;
  }

  static validate(input) {
    const s = input instanceof StoreModel ? input.toRecord() : new StoreModel(input || {}).toRecord();
    const errors = [];
    if (!s.name) errors.push({ code: 'MISSING_NAME', field: 'name', message: '店名必填' });
    if (!s.country_code) errors.push({ code: 'MISSING_COUNTRY', field: 'country_code', message: '國家/地區必填' });
    return { ok: errors.length === 0, errors, warnings: [] };
  }
}

/* =========================================================
 * 5. CountryModel
 * ========================================================= */
export class CountryModel {
  constructor(overrides = {}) {
    this.code = toStringSafe(overrides.code).trim().toUpperCase();
    this.name = toStringSafe(overrides.name || getCountryName(this.code)).trim();
    this.name_en = toStringSafe(overrides.name_en).trim();
    this.currency_code = toStringSafe(overrides.currency_code).trim();
    this.updated_at = overrides.updated_at || nowISO();
  }

  toRecord() {
    return {
      code: this.code,
      name: this.name,
      name_en: this.name_en,
      currency_code: this.currency_code,
      updated_at: this.updated_at,
    };
  }

  toJSON() {
    return this.toRecord();
  }

  static create(overrides = {}) {
    return new CountryModel(overrides);
  }

  static fromCode(code, nameEn = '') {
    return new CountryModel({ code, name_en: nameEn });
  }

  static fromRecord(record) {
    return new CountryModel(record || {});
  }
}

/* =========================================================
 * 6. ExchangeRateModel
 * ========================================================= */
export class ExchangeRateModel {
  constructor(overrides = {}) {
    const now = nowISO();
    this.id = overrides.id || generateUUID();
    this.base_currency = toStringSafe(overrides.base_currency, BASE_CURRENCY).trim().toUpperCase() || BASE_CURRENCY;
    this.quote_currency = toStringSafe(overrides.quote_currency, BASE_CURRENCY).trim().toUpperCase() || BASE_CURRENCY;
    const rateNum = toNumberOrNull(overrides.rate);
    this.rate = rateNum !== null && rateNum > 0 ? rateNum : 1;
    this.date = normalizeDate(overrides.date === undefined ? todayISO() : overrides.date, '');
    this.source = toStringSafe(overrides.source, 'manual').trim() || 'manual';
    this.created_at = overrides.created_at || now;
    this.updated_at = overrides.updated_at || now;
  }

  /** 匯率方向：1 quote_currency = rate base_currency */
  get direction() {
    return 'quote_to_base';
  }

  get isBase() {
    return this.quote_currency === this.base_currency;
  }

  /**
   * 把 quote_currency 的最小單位金額折算為 base_currency 最小單位
   */
  convertToBaseMinor(quoteMinor) {
    const q = Number(quoteMinor);
    if (!Number.isFinite(q)) return 0;
    if (this.isBase) return Math.round(q);

    const quoteMajor = fromMinor(q, this.quote_currency, MINOR_UNITS);
    const baseMajor = quoteMajor * this.rate;
    return Math.round(baseMajor * 100); // 基準幣目前 HKD 為 2 位小數
  }

  touch() {
    this.updated_at = nowISO();
    return this;
  }

  toRecord() {
    return {
      id: this.id,
      base_currency: this.base_currency,
      quote_currency: this.quote_currency,
      rate: this.rate,
      date: this.date,
      source: this.source,
      created_at: this.created_at,
      updated_at: this.updated_at,
    };
  }

  toJSON() {
    return this.toRecord();
  }

  static create(overrides = {}) {
    return new ExchangeRateModel(overrides);
  }

  static fromRecord(record) {
    return new ExchangeRateModel(record || {});
  }

  static validate(input) {
    const r = input instanceof ExchangeRateModel ? input.toRecord() : new ExchangeRateModel(input || {}).toRecord();
    const errors = [];
    if (!r.quote_currency) errors.push({ code: 'MISSING_QUOTE_CURRENCY', field: 'quote_currency', message: '報價幣必填' });
    if (!Number.isFinite(r.rate) || r.rate <= 0) errors.push({ code: 'INVALID_RATE', field: 'rate', message: '匯率需大於 0' });
    if (!r.date || !isValidISODate(r.date)) errors.push({ code: 'INVALID_DATE', field: 'date', message: '匯率日期格式錯誤' });
    return { ok: errors.length === 0, errors, warnings: [] };
  }
}

/* =========================================================
 * 7. SettingModel / MetaModel
 * ========================================================= */
export class SettingModel {
  constructor(overrides = {}) {
    this.key = toStringSafe(overrides.key).trim();
    this.value = overrides.value !== undefined ? overrides.value : null;
    this.updated_at = overrides.updated_at || nowISO();
  }

  toRecord() {
    return {
      key: this.key,
      value: this.value,
      updated_at: this.updated_at,
    };
  }

  toJSON() {
    return this.toRecord();
  }

  static create(overrides = {}) {
    return new SettingModel(overrides);
  }

  static fromRecord(record) {
    return new SettingModel(record || {});
  }
}

export class MetaModel extends SettingModel {}

/* =========================================================
 * 8. ExportBundleModel
 * ========================================================= */
export class ExportBundleModel {
  constructor(overrides = {}) {
    this.schema_version = overrides.schema_version ?? 1;
    this.exported_at = overrides.exported_at || nowISO();
    this.app_version = overrides.app_version || '0.1.0';
    this.base_currency = overrides.base_currency || BASE_CURRENCY;

    const data = overrides.data || {};
    this.data = {
      settings: Array.isArray(data.settings) ? data.settings : [],
      countries: Array.isArray(data.countries) ? data.countries : [],
      stores: Array.isArray(data.stores) ? data.stores : [],
      products: Array.isArray(data.products) ? data.products : [],
      exchange_rates: Array.isArray(data.exchange_rates) ? data.exchange_rates : [],
      transactions: Array.isArray(data.transactions) ? data.transactions : [],
      price_observations: Array.isArray(data.price_observations) ? data.price_observations : [],
    };
  }

  toRecord() {
    return {
      schema_version: this.schema_version,
      exported_at: this.exported_at,
      app_version: this.app_version,
      base_currency: this.base_currency,
      data: {
        settings: [...this.data.settings],
        countries: [...this.data.countries],
        stores: [...this.data.stores],
        products: [...this.data.products],
        exchange_rates: [...this.data.exchange_rates],
        transactions: [...this.data.transactions],
        price_observations: [...this.data.price_observations],
      },
    };
  }

  toJSON() {
    return this.toRecord();
  }

  static create(overrides = {}) {
    return new ExportBundleModel(overrides);
  }

  static fromJSON(obj) {
    return new ExportBundleModel(obj || {});
  }

  static validate(input) {
    const b = input instanceof ExportBundleModel ? input.toRecord() : (input || {});
    const errors = [];
    if (!b.schema_version && b.schema_version !== 0) {
      errors.push({ code: 'MISSING_SCHEMA_VERSION', field: 'schema_version', message: '缺少 schema_version' });
    }
    if (!b.data || typeof b.data !== 'object') {
      errors.push({ code: 'MISSING_DATA', field: 'data', message: '缺少 data 區塊' });
    }
    return { ok: errors.length === 0, errors, warnings: [] };
  }
}

/* =========================================================
 * 9. 篩選與摘要 helper
 * ========================================================= */

/**
 * 交易篩選：與 transactions.html 的篩選列一致
 * 預設排除軟刪除；若要包含請傳 includeDeleted: true
 */
export function matchesTransactionFilter(input, filter = {}) {
  if (!input) return false;
  const tx = input instanceof TransactionModel ? input : new TransactionModel(input);

  if (!filter.includeDeleted && tx.deleted_at) return false;
  if (filter.deletedOnly && !tx.deleted_at) return false;

  if (filter.month && tx.month_key !== filter.month) return false;
  if (filter.year && tx.year_key !== filter.year) return false;
  if (filter.type && tx.type !== filter.type) return false;

  if (filter.category) {
    const cat = tx.category || UNCATEGORIZED_LABEL;
    if (cat !== filter.category) return false;
  }
  if (filter.subcategory && tx.subcategory !== filter.subcategory) return false;

  if (filter.channel && tx.channel !== filter.channel) return false;
  if (filter.platform && tx.platform !== filter.platform) return false;
  if (filter.currency && tx.original_currency !== filter.currency) return false;
  if (filter.storeName && tx.store_name !== filter.storeName) return false;

  if (filter.minDate && (!tx.date || tx.date < filter.minDate)) return false;
  if (filter.maxDate && (!tx.date || tx.date > filter.maxDate)) return false;

  if (filter.keyword) {
    const k = String(filter.keyword).trim().toLowerCase();
    if (k) {
      const hay = [
        tx.store_name,
        tx.product_name,
        tx.note,
        tx.platform,
        tx.channel,
        tx.category,
        tx.subcategory,
        tx.order_id,
      ].join(' ').toLowerCase();
      if (!hay.includes(k)) return false;
    }
  }

  return true;
}

/**
 * 物價觀察篩選：與 prices.html 一致
 */
export function matchesPriceFilter(input, filter = {}) {
  if (!input) return false;
  const obs = input instanceof PriceObservationModel ? input : new PriceObservationModel(input);

  if (!filter.includeDeleted && obs.deleted_at) return false;
  if (filter.productName && obs.product_name !== filter.productName) return false;
  if (filter.productSpec && obs.product_spec !== filter.productSpec) return false;
  if (filter.productUnit && obs.product_unit !== filter.productUnit) return false;
  if (filter.storeName && obs.store_name !== filter.storeName) return false;
  if (filter.countryCode && obs.country_code !== filter.countryCode) return false;
  if (filter.currency && obs.original_currency !== filter.currency) return false;
  if (filter.minDate && (!obs.date || obs.date < filter.minDate)) return false;
  if (filter.maxDate && (!obs.date || obs.date > filter.maxDate)) return false;

  if (filter.keyword) {
    const k = String(filter.keyword).trim().toLowerCase();
    if (k) {
      const hay = [
        obs.product_name,
        obs.product_spec,
        obs.product_unit,
        obs.store_name,
        obs.country_code,
        obs.note,
      ].join(' ').toLowerCase();
      if (!hay.includes(k)) return false;
    }
  }

  return true;
}

/**
 * 交易摘要：收入、支出、淨額
 * options:
 *   displayCurrency: 'HKD' | 'CNY' | ...
 *   rates: 匯率表
 *   excludeDeleted: 預設 true
 *   type: 可只統計 'expense' 或 'income'
 */
export function summarizeTransactions(inputs = [], options = {}) {
  const {
    displayCurrency = BASE_CURRENCY,
    rates = DEFAULT_RATES_TO_HKD,
    excludeDeleted = true,
    type,
  } = options;

  let count = 0;
  let incomeMinor = 0;
  let expenseMinor = 0;

  for (const input of inputs) {
    if (!input) continue;
    const tx = input instanceof TransactionModel ? input : new TransactionModel(input);
    if (excludeDeleted && tx.deleted_at) continue;
    if (type && tx.type !== type) continue;

    const amt = tx.toDisplayMinor(displayCurrency, rates);
    count++;
    if (tx.isIncome) incomeMinor += amt;
    else expenseMinor += amt;
  }

  return {
    count,
    currency: displayCurrency,
    incomeMinor,
    expenseMinor,
    netMinor: incomeMinor - expenseMinor,
    incomeFormatted: formatMoney(incomeMinor, displayCurrency),
    expenseFormatted: formatMoney(expenseMinor, displayCurrency),
    netFormatted: formatMoney(incomeMinor - expenseMinor, displayCurrency),
  };
}

/**
 * 分類摘要：預設只統計支出，按主分類聚合
 * 回傳陣列按金額降序，含百分比
 */
export function summarizeByCategory(inputs = [], options = {}) {
  const {
    displayCurrency = BASE_CURRENCY,
    rates = DEFAULT_RATES_TO_HKD,
    excludeDeleted = true,
    type = TRANSACTION_TYPE.EXPENSE,
    includeUncategorized = true,
  } = options;

  const map = new Map();
  let total = 0;

  for (const input of inputs) {
    if (!input) continue;
    const tx = input instanceof TransactionModel ? input : new TransactionModel(input);
    if (excludeDeleted && tx.deleted_at) continue;
    if (tx.type !== type) continue;

    const cat = tx.category || UNCATEGORIZED_LABEL;
    if (!includeUncategorized && !tx.category) continue;

    const amt = Math.abs(tx.toDisplayMinor(displayCurrency, rates));
    if (amt <= 0) continue;

    const entry = map.get(cat) || { category: cat, amountMinor: 0, count: 0 };
    entry.amountMinor += amt;
    entry.count += 1;
    map.set(cat, entry);
    total += amt;
  }

  return Array.from(map.values())
    .map((e) => ({
      ...e,
      currency: displayCurrency,
      percentage: total > 0 ? (e.amountMinor / total) * 100 : 0,
      formatted: formatMoney(e.amountMinor, displayCurrency),
    }))
    .sort((a, b) => b.amountMinor - a.amountMinor);
}

/* =========================================================
 * 10. 掛載到 window
 * ========================================================= */
if (typeof window !== 'undefined') {
  window.AppModels = Object.assign(window.AppModels || {}, {
    MODELS_VERSION,
    EXPENSE_CATEGORY_TREE,
    INCOME_CATEGORY_TREE,
    CATEGORY_TREES,
    UNCATEGORIZED_LABEL,

    generateUUID,
    nowISO,
    todayISO,
    normalizeDate,
    isValidISODate,

    getCategoryTree,
    getAllCategories,
    getSubcategories,
    isValidCategory,
    isValidSubcategory,

    TransactionModel,
    PriceObservationModel,
    ProductModel,
    StoreModel,
    CountryModel,
    ExchangeRateModel,
    SettingModel,
    MetaModel,
    ExportBundleModel,

    matchesTransactionFilter,
    matchesPriceFilter,
    summarizeTransactions,
    summarizeByCategory,
  });
}

/* ---------- 預設匯出 ---------- */
export default {
  MODELS_VERSION,
  EXPENSE_CATEGORY_TREE,
  INCOME_CATEGORY_TREE,
  CATEGORY_TREES,
  UNCATEGORIZED_LABEL,

  generateUUID,
  nowISO,
  todayISO,
  normalizeDate,
  isValidISODate,

  getCategoryTree,
  getAllCategories,
  getSubcategories,
  isValidCategory,
  isValidSubcategory,

  TransactionModel,
  PriceObservationModel,
  ProductModel,
  StoreModel,
  CountryModel,
  ExchangeRateModel,
  SettingModel,
  MetaModel,
  ExportBundleModel,

  matchesTransactionFilter,
  matchesPriceFilter,
  summarizeTransactions,
  summarizeByCategory,
};
