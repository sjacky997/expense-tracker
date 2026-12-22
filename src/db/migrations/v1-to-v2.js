/* =========================================================
 * src/db/migrations/v1-to-v2.js — IndexedDB v1 → v2 遷移
 * ---------------------------------------------------------
 * 呼叫時機：
 *   1. 在 db.js 的 onupgradeneeded 內：
 *        import { upgradeV1ToV2 } from './migrations/v1-to-v2.js';
 *        upgradeV1ToV2(db, event.oldVersion, event.newVersion, tx);
 *
 *   2. 獨立修復 / 回填（可選）：
 *        import { runV1ToV2DataMigration } from './migrations/v1-to-v2.js';
 *        await runV1ToV2DataMigration();
 *
 * 重要：
 *   - onupgradeneeded 的 versionchange transaction 內不能 await；
 *     本檔的 upgradeV1ToV2 使用 cursor + 同步回呼，安全不阻塞。
 *   - 為避免與 db.js 循環依賴，本檔不 import db.js；
 *     獨立遷移時直接使用 indexedDB.open(DB_NAME)。
 *   - DB_VERSION 在 v2 結束；若未來升 v3，請另建 v2-to-v3.js。
 * ========================================================= */

import {
  DB_NAME,
  DB_VERSION,
  STORES,
  CORE_STORE_NAMES,
  STORE_DEFINITIONS,
  BASE_CURRENCY,
  deriveDateKeys,
} from '../schema.js';

/* ---------- 幣種小數位（與其他頁面一致） ---------- */
function minorUnitOf(currency) {
  return currency === 'JPY' || currency === 'KRW' ? 1 : 100;
}

/* ---------- 安全取得或建立 Object Store ---------- */
function getOrCreateStore(db, tx, storeName) {
  const def = STORE_DEFINITIONS[storeName];
  const options = def
    ? { keyPath: def.keyPath, autoIncrement: !!def.autoIncrement }
    : { keyPath: 'id' };

  let store;
  if (!db.objectStoreNames.contains(storeName)) {
    store = db.createObjectStore(storeName, options);
  } else {
    store = tx.objectStore(storeName);
  }
  return store;
}

/* ---------- 補齊索引 ---------- */
function ensureIndexes(store, storeName) {
  const def = STORE_DEFINITIONS[storeName];
  if (!def || !Array.isArray(def.indexes)) return;

  for (const idx of def.indexes) {
    if (!store.indexNames.contains(idx.name)) {
      store.createIndex(idx.name, idx.keyPath, { unique: !!idx.unique });
    }
  }
}

/* ---------- 建立 / 升級 v2 結構 ---------- */
export function ensureV2Schema(db, tx) {
  // 1. 核心四個倉庫（transactions 可能已存在於 v1）
  for (const storeName of CORE_STORE_NAMES) {
    const store = getOrCreateStore(db, tx, storeName);
    ensureIndexes(store, storeName);
  }

  // 2. 可選：若 schema.js 未來啟用 countries / exchange_rates / settings / meta，
  //    這裡可一併建立；目前 CORE_STORE_NAMES 只含四個，故不建。
}

/* ---------- 單筆交易紀錄 v1 → v2 正規化 ---------- */
/**
 * 保留未知欄位（...record），只補齊/修正 v2 必要欄位，
 * 避免舊資料欄位遺失。
 */
export function normalizeTransactionV1ToV2(record, fallbackId) {
  const now = new Date().toISOString();
  const src = record || {};

  const date = src.date || '';
  const keys = deriveDateKeys(date);

  // 相容舊欄位名稱
  const storeName = src.store_name || src.store || '';
  const productName = src.product_name || src.product || '';
  const note = src.note || src.remark || '';

  // 幣種與金額：v1 可能只有 currency / amount，或已有多幣欄位
  const baseCurrency = src.base_currency || BASE_CURRENCY;
  let originalCurrency = src.original_currency || src.currency || baseCurrency;
  let originalAmountMinor;

  if (Number.isFinite(src.original_amount_minor)) {
    originalAmountMinor = src.original_amount_minor;
  } else if (Number.isFinite(src.amount_minor)) {
    originalAmountMinor = src.amount_minor;
  } else if (Number.isFinite(src.amount)) {
    originalAmountMinor = Math.round(src.amount * minorUnitOf(originalCurrency));
  } else if (Number.isFinite(src.base_amount_minor)) {
    // 只有基準幣金額：視為原幣即基準幣
    originalCurrency = baseCurrency;
    originalAmountMinor = src.base_amount_minor;
  } else {
    originalAmountMinor = 0;
  }

  // 匯率
  let exchangeRate;
  if (Number.isFinite(src.exchange_rate) && src.exchange_rate > 0) {
    exchangeRate = src.exchange_rate;
  } else if (originalCurrency === baseCurrency) {
    exchangeRate = 1;
  } else if (
    Number.isFinite(src.base_amount_minor) &&
    originalAmountMinor > 0 &&
    src.base_amount_minor > 0
  ) {
    // 粗略回推：base_major / orig_major
    const origMajor = originalAmountMinor / minorUnitOf(originalCurrency);
    const baseMajor = src.base_amount_minor / 100;
    exchangeRate = origMajor > 0 ? baseMajor / origMajor : 1;
  } else {
    exchangeRate = 1;
  }

  // 基準幣金額
  let baseAmountMinor;
  if (Number.isFinite(src.base_amount_minor)) {
    baseAmountMinor = src.base_amount_minor;
  } else {
    const origMajor = originalAmountMinor / minorUnitOf(originalCurrency);
    baseAmountMinor = Math.round(origMajor * exchangeRate * 100);
  }

  // 類型
  let type = src.type;
  if (type !== 'income' && type !== 'expense') {
    // 舊資料若只有負數/正數金額，支出為負、收入為正
    if (Number.isFinite(src.amount)) {
      type = src.amount < 0 ? 'expense' : 'expense';
    } else {
      type = 'expense';
    }
  }

  // 渠道與平台
  let platform = src.platform || 'offline';
  let channel = src.channel;
  if (channel !== 'offline' && channel !== 'online') {
    channel = platform && platform !== 'offline' ? 'online' : 'offline';
  }
  if (channel === 'offline') platform = platform || 'offline';

  // 軟刪除
  let deletedAt = src.deleted_at ?? null;
  if (deletedAt == null && (src.deleted === true || src.is_deleted === true)) {
    deletedAt = now;
  }

  return {
    ...src,
    id: src.id || fallbackId,
    date,
    month_key: src.month_key || keys.month_key,
    year_key: src.year_key || keys.year_key,

    type,
    channel,
    platform,

    store_name: storeName,
    product_name: productName,
    order_id: src.order_id || '',
    product_url: src.product_url || '',
    note,

    original_currency: originalCurrency,
    original_amount_minor: originalAmountMinor,
    exchange_rate: exchangeRate,
    exchange_rate_date: src.exchange_rate_date || date || now.slice(0, 10),
    base_currency: baseCurrency,
    base_amount_minor: baseAmountMinor,

    shipping_fee_minor: Number.isFinite(src.shipping_fee_minor)
      ? src.shipping_fee_minor
      : 0,
    quantity: Number.isFinite(src.quantity) ? src.quantity : 1,

    created_at: src.created_at || now,
    updated_at: now,
    deleted_at: deletedAt,
  };
}

/* ---------- 在 versionchange transaction 內回填交易資料 ---------- */
/**
 * 使用 cursor，不 await，避免 versionchange transaction 提前 commit。
 * 回傳一個 Promise，於 tx 完成 / 失敗時 resolve / reject（可選 await）。
 */
export function migrateTransactionsDataInUpgrade(tx) {
  return new Promise((resolve, reject) => {
    if (!tx.objectStoreNames || !Array.from(tx.objectStoreNames).includes(STORES.TRANSACTIONS)) {
      resolve({ migrated: 0 });
      return;
    }

    const store = tx.objectStore(STORES.TRANSACTIONS);
    const req = store.openCursor();
    let migrated = 0;

    req.onsuccess = (event) => {
      const cursor = event.target.result;
      if (!cursor) {
        resolve({ migrated });
        return;
      }

      try {
        const normalized = normalizeTransactionV1ToV2(cursor.value, cursor.primaryKey);
        cursor.update(normalized);
        migrated++;
      } catch (err) {
        console.error('[migration v1→v2] 單筆轉換失敗:', cursor.primaryKey, err);
      }
      cursor.continue();
    };

    req.onerror = () => {
      reject(req.error || new Error('migrateTransactionsDataInUpgrade 失敗'));
    };
  });
}

/* ---------- 主入口：在 onupgradeneeded 內呼叫 ---------- */
/**
 * @param {IDBDatabase} db
 * @param {number} oldVersion
 * @param {number} newVersion
 * @param {IDBTransaction} tx  versionchange transaction
 * @returns {Promise<{ migrated: number }>}
 */
export function upgradeV1ToV2(db, oldVersion, newVersion, tx) {
  // 1. 結構：確保 v2 四個倉庫與索引存在
  ensureV2Schema(db, tx);

  // 2. 資料：若從 v1 升級，回填 transactions 欄位
  const needDataMigration = oldVersion < 2;

  if (!needDataMigration) {
    return Promise.resolve({ migrated: 0 });
  }

  // 注意：不要在 tx 內 await 其他非 IDB 操作；
  // 這裡回傳的 Promise 只是方便呼叫端知道 cursor 跑完，
  // 真正 commit 由 tx.oncomplete 決定。
  return migrateTransactionsDataInUpgrade(tx);
}

/* ---------- 獨立回填（可選）：資料庫已是 v2 但紀錄缺欄位 ---------- */
/**
 * 若之前只做了結構升級、沒回填資料，或從其他地方匯入舊格式，
 * 可在應用啟動時呼叫此函式。會以 readwrite transaction 逐批游標更新。
 */
export function runV1ToV2DataMigration(dbInstance) {
  return new Promise((resolve, reject) => {
    const start = () => {
      const db = dbInstance || null;
      if (!db) {
        // 直接開啟現有資料庫（不指定版本）
        const req = indexedDB.open(DB_NAME);
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const opened = req.result;
          try {
            doMigration(opened)
              .then((res) => { opened.close(); resolve(res); })
              .catch((err) => { opened.close(); reject(err); });
          } catch (err) {
            opened.close();
            reject(err);
          }
        };
        return;
      }
      doMigration(db)
        .then(resolve)
        .catch(reject);
    };

    start();
  });

  function doMigration(db) {
    return new Promise((resolve, reject) => {
      if (!db.objectStoreNames.contains(STORES.TRANSACTIONS)) {
        resolve({ migrated: 0 });
        return;
      }

      const tx = db.transaction(STORES.TRANSACTIONS, 'readwrite');
      const store = tx.objectStore(STORES.TRANSACTIONS);
      const req = store.openCursor();
      let migrated = 0;

      req.onsuccess = (event) => {
        const cursor = event.target.result;
        if (!cursor) return;
        try {
          const normalized = normalizeTransactionV1ToV2(cursor.value, cursor.primaryKey);
          cursor.update(normalized);
          migrated++;
        } catch (err) {
          console.error('[migration v1→v2] 回填單筆失敗:', cursor.primaryKey, err);
        }
        cursor.continue();
      };

      req.onerror = () => reject(req.error);

      tx.oncomplete = () => resolve({ migrated });
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('transaction aborted'));
    });
  }
}

/* ---------- 與 db.js 的整合範例 ---------- */
/*
import { upgradeV1ToV2 } from './migrations/v1-to-v2.js';

function upgradeSchema(db, oldVersion, newVersion, tx) {
  if (oldVersion < 2) {
    // 交由遷移模組處理結構＋資料
    upgradeV1ToV2(db, oldVersion, newVersion, tx);
  } else {
    // 已是 v2：只確保核心倉庫與索引存在（例如缺索引時補建）
    ensureV2Schema(db, tx);
  }
}
*/

/* ---------- 預設匯出 ---------- */
export default {
  ensureV2Schema,
  normalizeTransactionV1ToV2,
  migrateTransactionsDataInUpgrade,
  upgradeV1ToV2,
  runV1ToV2DataMigration,
};
