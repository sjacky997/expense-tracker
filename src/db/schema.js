/* =========================================================
 * src/db/schema.js — IndexedDB Schema 宣告（方案一）
 * ---------------------------------------------------------
 * 職責：
 *   1. 定義 DB_NAME、DB_VERSION、STORES 枚舉
 *   2. 定義每個 Object Store 的 keyPath、autoIncrement、索引
 *   3. 定義欄位必填/型別/預設值（給 repo / service 驗證用）
 *   4. 提供 record factory（建立預設欄位，確保欄位齊全）
 *   5. 提供 schema 相容性檢查工具
 *
 * 注意：
 *   - 這是 ES module，需用 <script type="module"> 載入。
 *   - DB_VERSION 必須與所有頁面一致；目前統一為 2。
 *   - 若未來要新增 store 或索引，請把 DB_VERSION 升為 3，
 *     並確保所有頁面都改用 db.js（不再各自寫 openDB）。
 * ========================================================= */

/* ---------- 資料庫常數 ---------- */
export const DB_NAME = 'expense_tracker_db';
export const DB_VERSION = 2;

/* 匯出 JSON 用的邏輯 schema 版本（與 IndexedDB 版本分開） */
export const EXPORT_SCHEMA_VERSION = 1;

export const BASE_CURRENCY = 'HKD';

/* ---------- Store 名稱 ---------- */
export const STORES = Object.freeze({
  TRANSACTIONS: 'transactions',
  PRICE_OBSERVATIONS: 'price_observations',
  PRODUCTS: 'products',
  STORES: 'stores',

  // 以下為預留 / 擴充用；目前 v2 核心頁面只強制使用上面四個。
  // 若要啟用，請把 DB_VERSION 升為 3 並由 db.js 的 upgradeSchema 建立。
  COUNTRIES: 'countries',
  EXCHANGE_RATES: 'exchange_rates',
  SETTINGS: 'settings',
  META: 'meta',
});

/* v2 核心倉庫清單（db.js 的 upgradeSchema 至少會建立這四個） */
export const CORE_STORE_NAMES = Object.freeze([
  STORES.TRANSACTIONS,
  STORES.PRICE_OBSERVATIONS,
  STORES.PRODUCTS,
  STORES.STORES,
]);

/* 全部宣告的倉庫清單（含擴充） */
export const ALL_STORE_NAMES = Object.freeze(Object.values(STORES));

/* ---------- 索引定義輔助 ---------- */
/**
 * @typedef {Object} IndexDefinition
 * @property {string} name      索引名稱
 * @property {string|string[]} keyPath 索引鍵路徑（可為複合）
 * @property {boolean} [unique] 是否唯一
 */

/**
 * @typedef {Object} StoreDefinition
 * @property {string} keyPath
 * @property {boolean} [autoIncrement]
 * @property {IndexDefinition[]} indexes
 */

/* ---------- 各 Store 的 Schema 定義 ---------- */
export const STORE_DEFINITIONS = Object.freeze({
  [STORES.TRANSACTIONS]: {
    keyPath: 'id',
    autoIncrement: false,
    indexes: [
      { name: 'date', keyPath: 'date' },
      { name: 'month_key', keyPath: 'month_key' },
      { name: 'year_key', keyPath: 'year_key' },
      { name: 'type', keyPath: 'type' },
      { name: 'category', keyPath: 'category' },
      { name: 'channel', keyPath: 'channel' },
      { name: 'platform', keyPath: 'platform' },
      { name: 'base_currency', keyPath: 'base_currency' },
      { name: 'original_currency', keyPath: 'original_currency' },
      // 複合索引：方便按月＋類型查
      { name: 'month_type', keyPath: ['month_key', 'type'] },
      // 軟刪除過濾用
      { name: 'deleted_at', keyPath: 'deleted_at' },
    ],
  },

  [STORES.PRICE_OBSERVATIONS]: {
    keyPath: 'id',
    autoIncrement: false,
    indexes: [
      { name: 'date', keyPath: 'date' },
      { name: 'month_key', keyPath: 'month_key' },
      { name: 'year_key', keyPath: 'year_key' },
      { name: 'product_id', keyPath: 'product_id' },
      { name: 'store_id', keyPath: 'store_id' },
      { name: 'country_code', keyPath: 'country_code' },
      { name: 'original_currency', keyPath: 'original_currency' },
      { name: 'product_date', keyPath: ['product_id', 'date'] },
      { name: 'product_country', keyPath: ['product_id', 'country_code'] },
      { name: 'deleted_at', keyPath: 'deleted_at' },
    ],
  },

  [STORES.PRODUCTS]: {
    keyPath: 'id',
    autoIncrement: false,
    indexes: [
      { name: 'name', keyPath: 'name' },
      { name: 'category', keyPath: 'category' },
      // 標準化去重關鍵：name + spec + unit
      { name: 'name_spec_unit', keyPath: ['name', 'spec', 'unit'] },
    ],
  },

  [STORES.STORES]: {
    keyPath: 'id',
    autoIncrement: false,
    indexes: [
      { name: 'name', keyPath: 'name' },
      { name: 'country_code', keyPath: 'country_code' },
      // 標準化去重關鍵：name + country_code
      { name: 'name_country', keyPath: ['name', 'country_code'] },
    ],
  },

  [STORES.COUNTRIES]: {
    keyPath: 'code',
    autoIncrement: false,
    indexes: [
      { name: 'name', keyPath: 'name' },
    ],
  },

  [STORES.EXCHANGE_RATES]: {
    keyPath: 'id',
    autoIncrement: false,
    indexes: [
      { name: 'base_currency', keyPath: 'base_currency' },
      { name: 'quote_currency', keyPath: 'quote_currency' },
      { name: 'date', keyPath: 'date' },
      // 查某幣種某日匯率
      { name: 'quote_date', keyPath: ['quote_currency', 'date'] },
      // 查某幣種所有歷史
      { name: 'base_quote', keyPath: ['base_currency', 'quote_currency'] },
    ],
  },

  [STORES.SETTINGS]: {
    keyPath: 'key',
    autoIncrement: false,
    indexes: [],
  },

  [STORES.META]: {
    keyPath: 'key',
    autoIncrement: false,
    indexes: [],
  },
});

/* ---------- 欄位定義（供 repo / service 驗證與文件） ---------- */
export const FIELD_SPECS = Object.freeze({
  [STORES.TRANSACTIONS]: {
    required: [
      'id',
      'date',
      'month_key',
      'year_key',
      'type',
      'original_currency',
      'original_amount_minor',
      'base_currency',
      'base_amount_minor',
    ],
    enums: {
      type: ['income', 'expense'],
      channel: ['offline', 'online'],
    },
    integerFields: [
      'original_amount_minor',
      'base_amount_minor',
      'shipping_fee_minor',
      'quantity',
    ],
    dateFields: ['date', 'exchange_rate_date'],
    timestampFields: ['created_at', 'updated_at', 'deleted_at'],
  },

  [STORES.PRICE_OBSERVATIONS]: {
    required: [
      'id',
      'date',
      'month_key',
      'year_key',
      'product_id',
      'product_name',
      'store_id',
      'store_name',
      'country_code',
      'original_currency',
      'original_amount_minor',
      'base_currency',
      'base_amount_minor',
    ],
    integerFields: ['original_amount_minor', 'base_amount_minor'],
    dateFields: ['date', 'exchange_rate_date'],
    timestampFields: ['created_at', 'updated_at', 'deleted_at'],
  },

  [STORES.PRODUCTS]: {
    required: ['id', 'name'],
    timestampFields: ['created_at', 'updated_at'],
  },

  [STORES.STORES]: {
    required: ['id', 'name', 'country_code'],
    timestampFields: ['created_at', 'updated_at'],
  },

  [STORES.EXCHANGE_RATES]: {
    required: ['id', 'base_currency', 'quote_currency', 'rate', 'date'],
    dateFields: ['date'],
    timestampFields: ['created_at', 'updated_at'],
  },

  [STORES.SETTINGS]: {
    required: ['key', 'value'],
    timestampFields: ['updated_at'],
  },

  [STORES.META]: {
    required: ['key', 'value'],
    timestampFields: ['updated_at'],
  },
});

/* ---------- 工具：日期 key 衍生 ---------- */
export function deriveDateKeys(dateStr) {
  const s = String(dateStr || '');
  const [y, m] = s.split('-');
  return {
    year_key: y || '',
    month_key: y && m ? `${y}-${m}` : '',
  };
}

/* ---------- Record Factories ---------- */

/**
 * 建立交易 record 的完整預設結構
 * 傳入的 overrides 會覆蓋預設值；日期 key 若未提供會自動衍生。
 */
export function createTransactionRecord(overrides = {}) {
  const now = new Date().toISOString();
  const date = overrides.date || '';
  const keys = deriveDateKeys(date);

  return {
    id: overrides.id || '',
    date,
    month_key: overrides.month_key || keys.month_key,
    year_key: overrides.year_key || keys.year_key,

    type: overrides.type || 'expense',
    channel: overrides.channel || 'offline',
    platform: overrides.platform || 'offline',

    category: overrides.category || '',
    subcategory: overrides.subcategory || '',

    store_name: overrides.store_name || '',
    product_name: overrides.product_name || '',
    order_id: overrides.order_id || '',
    product_url: overrides.product_url || '',
    note: overrides.note || '',

    original_currency: overrides.original_currency || BASE_CURRENCY,
    original_amount_minor: Number.isFinite(overrides.original_amount_minor)
      ? overrides.original_amount_minor
      : 0,
    exchange_rate: Number.isFinite(overrides.exchange_rate)
      ? overrides.exchange_rate
      : 1,
    exchange_rate_date: overrides.exchange_rate_date || date,
    base_currency: overrides.base_currency || BASE_CURRENCY,
    base_amount_minor: Number.isFinite(overrides.base_amount_minor)
      ? overrides.base_amount_minor
      : 0,

    shipping_fee_minor: Number.isFinite(overrides.shipping_fee_minor)
      ? overrides.shipping_fee_minor
      : 0,
    quantity: Number.isFinite(overrides.quantity) ? overrides.quantity : 1,

    created_at: overrides.created_at || now,
    updated_at: overrides.updated_at || now,
    deleted_at: overrides.deleted_at ?? null,
  };
}

/**
 * 建立物價觀察 record
 */
export function createPriceObservationRecord(overrides = {}) {
  const now = new Date().toISOString();
  const date = overrides.date || '';
  const keys = deriveDateKeys(date);

  return {
    id: overrides.id || '',
    date,
    month_key: overrides.month_key || keys.month_key,
    year_key: overrides.year_key || keys.year_key,

    product_id: overrides.product_id || '',
    product_name: overrides.product_name || '',
    product_spec: overrides.product_spec || '',
    product_unit: overrides.product_unit || '',

    store_id: overrides.store_id || '',
    store_name: overrides.store_name || '',
    country_code: overrides.country_code || '',

    original_currency: overrides.original_currency || BASE_CURRENCY,
    original_amount_minor: Number.isFinite(overrides.original_amount_minor)
      ? overrides.original_amount_minor
      : 0,
    exchange_rate: Number.isFinite(overrides.exchange_rate)
      ? overrides.exchange_rate
      : 1,
    exchange_rate_date: overrides.exchange_rate_date || date,
    base_currency: overrides.base_currency || BASE_CURRENCY,
    base_amount_minor: Number.isFinite(overrides.base_amount_minor)
      ? overrides.base_amount_minor
      : 0,

    note: overrides.note || '',
    created_at: overrides.created_at || now,
    updated_at: overrides.updated_at || now,
    deleted_at: overrides.deleted_at ?? null,
  };
}

/**
 * 建立商品 record
 */
export function createProductRecord(overrides = {}) {
  const now = new Date().toISOString();
  return {
    id: overrides.id || '',
    name: overrides.name || '',
    spec: overrides.spec || '',
    unit: overrides.unit || '',
    category: overrides.category || '',
    created_at: overrides.created_at || now,
    updated_at: overrides.updated_at || now,
  };
}

/**
 * 建立店鋪 record
 */
export function createStoreRecord(overrides = {}) {
  const now = new Date().toISOString();
  return {
    id: overrides.id || '',
    name: overrides.name || '',
    country_code: overrides.country_code || 'HK',
    created_at: overrides.created_at || now,
    updated_at: overrides.updated_at || now,
  };
}

/**
 * 建立匯率 record
 * rate 方向：1 quote_currency = rate base_currency
 */
export function createExchangeRateRecord(overrides = {}) {
  const now = new Date().toISOString();
  return {
    id: overrides.id || '',
    base_currency: overrides.base_currency || BASE_CURRENCY,
    quote_currency: overrides.quote_currency || BASE_CURRENCY,
    rate: Number.isFinite(overrides.rate) ? overrides.rate : 1,
    date: overrides.date || '',
    source: overrides.source || 'manual',
    created_at: overrides.created_at || now,
    updated_at: overrides.updated_at || now,
  };
}

/* ---------- 驗證工具（基礎，不依賴外部 lib） ---------- */

/**
 * 檢查 record 是否具備必填欄位；回傳 { ok, missing }
 */
export function checkRequiredFields(storeName, record) {
  const spec = FIELD_SPECS[storeName];
  if (!spec) return { ok: true, missing: [] };

  const missing = spec.required.filter((key) => {
    const v = record?.[key];
    return v === undefined || v === null || v === '';
  });

  return { ok: missing.length === 0, missing };
}

/**
 * 檢查 enum 欄位值是否合法
 */
export function checkEnums(storeName, record) {
  const spec = FIELD_SPECS[storeName];
  if (!spec?.enums) return { ok: true, invalid: [] };

  const invalid = [];
  for (const [key, allowed] of Object.entries(spec.enums)) {
    const v = record?.[key];
    if (v !== undefined && v !== null && !allowed.includes(v)) {
      invalid.push({ key, value: v, allowed });
    }
  }
  return { ok: invalid.length === 0, invalid };
}

/**
 * 檢查整數欄位是否為整數（允許 undefined / null）
 */
export function checkIntegerFields(storeName, record) {
  const spec = FIELD_SPECS[storeName];
  if (!spec?.integerFields) return { ok: true, invalid: [] };

  const invalid = [];
  for (const key of spec.integerFields) {
    const v = record?.[key];
    if (v === undefined || v === null) continue;
    if (!Number.isInteger(v)) invalid.push({ key, value: v });
  }
  return { ok: invalid.length === 0, invalid };
}

/**
 * 綜合驗證 record
 */
export function validateRecord(storeName, record) {
  const req = checkRequiredFields(storeName, record);
  const enums = checkEnums(storeName, record);
  const ints = checkIntegerFields(storeName, record);

  return {
    ok: req.ok && enums.ok && ints.ok,
    missing: req.missing,
    invalidEnums: enums.invalid,
    invalidIntegers: ints.invalid,
  };
}

/* ---------- 與既有 IndexedDB 的相容性檢查 ---------- */
/**
 * 檢查目前資料庫是否至少包含核心倉庫與必要索引
 * 回傳 { ok, missingStores, missingIndexes }
 */
export function checkDatabaseCompatibility(db) {
  const missingStores = [];
  const missingIndexes = [];

  const existingStores = Array.from(db.objectStoreNames || []);

  for (const storeName of CORE_STORE_NAMES) {
    if (!existingStores.includes(storeName)) {
      missingStores.push(storeName);
      continue;
    }

    // 需要一個 versionchange transaction 才能查看索引
    try {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const def = STORE_DEFINITIONS[storeName];

      for (const idx of def.indexes) {
        if (!store.indexNames.contains(idx.name)) {
          missingIndexes.push(`${storeName}.${idx.name}`);
        }
      }
    } catch (err) {
      // 若無法讀取索引，不讓整體失敗
      console.warn('[schema] 無法檢查索引:', storeName, err);
    }
  }

  return {
    ok: missingStores.length === 0 && missingIndexes.length === 0,
    missingStores,
    missingIndexes,
  };
}

/* ---------- 預設匯出 ---------- */
export default {
  DB_NAME,
  DB_VERSION,
  EXPORT_SCHEMA_VERSION,
  BASE_CURRENCY,
  STORES,
  CORE_STORE_NAMES,
  ALL_STORE_NAMES,
  STORE_DEFINITIONS,
  FIELD_SPECS,
  deriveDateKeys,
  createTransactionRecord,
  createPriceObservationRecord,
  createProductRecord,
  createStoreRecord,
  createExchangeRateRecord,
  checkRequiredFields,
  checkEnums,
  checkIntegerFields,
  validateRecord,
  checkDatabaseCompatibility,
};
