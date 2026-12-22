/* =========================================================
 * src/db/db.js — IndexedDB 連線與通用存取層（方案一）
 * ---------------------------------------------------------
 * 資料庫：expense_tracker_db
 * 版本：2
 *
 * 倉庫：
 *   transactions
 *   price_observations
 *   products
 *   stores
 *
 * 功能：
 *   1. openDB()：開啟 / 升級 / 容錯降級
 *   2. 通用 CRUD：getAll / get / put / bulkPut / remove / clear
 *   3. 交易封裝：withStore / runTransaction
 *   4. 錯誤處理：VersionError / blocked / versionchange
 *   5. closeDB() / deleteDatabase()
 *
 * 注意：
 *   - 這是 ES module，需用 <script type="module"> 載入。
 *   - 與現有自包含 HTML 的 DB_VERSION 2、倉庫與索引完全相容。
 *   - IndexedDB 只能在 http(s) 或 localhost 使用；file:// 部分瀏覽器會限制。
 * ========================================================= */

/* ---------- 常數 ---------- */
export const DB_NAME = 'expense_tracker_db';
export const DB_VERSION = 2;

export const STORES = {
  TRANSACTIONS: 'transactions',
  PRICE_OBSERVATIONS: 'price_observations',
  PRODUCTS: 'products',
  STORES: 'stores',
};

/* ---------- 連線快取 ---------- */
let dbPromise = null;
let dbInstance = null;

/* ---------- 建立 / 升級 schema ---------- */
function ensureStore(db, name, options, indexes = []) {
  let store;

  if (!db.objectStoreNames.contains(name)) {
    store = db.createObjectStore(name, options);
  } else {
    // 從升級 transaction 取得既有倉庫
    // onupgradeneeded 時可透過 db.transaction 取得
    try {
      store = db.transaction.objectStore
        ? db.transaction.objectStore(name)
        : null;
    } catch {
      store = null;
    }
  }

  // 若無法取得既有 store（例如版本升級只加索引），用 transaction 取得
  if (!store) {
    try {
      const names = Array.from(db.objectStoreNames);
      // 這裡主要處理新建 store；既有 store 的索引補建在下方
      if (!names.includes(name)) return;
    } catch {
      // ignore
    }
  }

  // 建立索引（若已存在則跳過）
  if (store) {
    for (const idx of indexes) {
      if (!store.indexNames.contains(idx.name)) {
        store.createIndex(idx.name, idx.keyPath, idx.options || { unique: false });
      }
    }
  }
}

function upgradeSchema(db, oldVersion, newVersion, transaction) {
  const getOrCreate = (name, options, indexes) => {
    let store;
    if (!db.objectStoreNames.contains(name)) {
      store = db.createObjectStore(name, options);
    } else {
      store = transaction.objectStore(name);
    }
    for (const idx of indexes) {
      if (!store.indexNames.contains(idx.name)) {
        store.createIndex(idx.name, idx.keyPath, idx.options || { unique: false });
      }
    }
    return store;
  };

  // transactions
  getOrCreate(STORES.TRANSACTIONS, { keyPath: 'id' }, [
    { name: 'date', keyPath: 'date' },
    { name: 'month_key', keyPath: 'month_key' },
    { name: 'year_key', keyPath: 'year_key' },
    { name: 'type', keyPath: 'type' },
    { name: 'base_currency', keyPath: 'base_currency' },
    { name: 'platform', keyPath: 'platform' },
    { name: 'original_currency', keyPath: 'original_currency' },
  ]);

  // price_observations
  getOrCreate(STORES.PRICE_OBSERVATIONS, { keyPath: 'id' }, [
    { name: 'date', keyPath: 'date' },
    { name: 'month_key', keyPath: 'month_key' },
    { name: 'year_key', keyPath: 'year_key' },
    { name: 'product_id', keyPath: 'product_id' },
    { name: 'store_id', keyPath: 'store_id' },
    { name: 'country_code', keyPath: 'country_code' },
    { name: 'original_currency', keyPath: 'original_currency' },
  ]);

  // products
  getOrCreate(STORES.PRODUCTS, { keyPath: 'id' }, [
    { name: 'name', keyPath: 'name' },
  ]);

  // stores
  getOrCreate(STORES.STORES, { keyPath: 'id' }, [
    { name: 'name', keyPath: 'name' },
  ]);
}

/* ---------- 開啟資料庫 ---------- */
function openRaw(version) {
  return new Promise((resolve, reject) => {
    let req;
    try {
      req = version === undefined
        ? indexedDB.open(DB_NAME)
        : indexedDB.open(DB_NAME, version);
    } catch (err) {
      reject(err);
      return;
    }

    req.onupgradeneeded = (event) => {
      const db = event.target.result;
      const tx = event.target.transaction;
      try {
        upgradeSchema(db, event.oldVersion, event.newVersion, tx);
      } catch (err) {
        console.error('[db] upgradeSchema 失敗:', err);
      }
    };

    req.onsuccess = () => {
      const db = req.result;

      // 其他分頁要升級時，主動關閉目前連線，避免 blocked
      db.onversionchange = () => {
        console.info('[db] 偵測到 versionchange，關閉目前連線');
        try { db.close(); } catch {}
        dbInstance = null;
        dbPromise = null;
      };

      // 連線意外關閉
      db.onclose = () => {
        console.warn('[db] 連線已關閉');
        dbInstance = null;
        dbPromise = null;
      };

      resolve(db);
    };

    req.onerror = () => {
      reject(req.error || new Error('IndexedDB 開啟失敗'));
    };

    req.onblocked = () => {
      console.warn('[db] 開啟被其他分頁阻塞（blocked）');
      // 不直接 reject，讓瀏覽器在舊分頁關閉後繼續；但提供錯誤給呼叫端
      reject(new Error('IndexedDB blocked：請關閉其他開啟此網站的分頁'));
    };
  });
}

/**
 * 開啟資料庫（單例）
 * - 正常：以 DB_VERSION 開啟
 * - 若既有版本更高（VersionError）：改以不指定版本開啟
 */
export function openDB() {
  if (dbPromise) return dbPromise;

  dbPromise = (async () => {
    try {
      const db = await openRaw(DB_VERSION);
      dbInstance = db;
      return db;
    } catch (err) {
      const name = err && err.name;

      if (name === 'VersionError') {
        console.warn('[db] VersionError：既有資料庫版本較高，改用目前版本開啟');
        try {
          const db = await openRaw(undefined);
          dbInstance = db;
          return db;
        } catch (err2) {
          dbPromise = null;
          throw err2;
        }
      }

      dbPromise = null;
      throw err;
    }
  })();

  return dbPromise;
}

/* ---------- 關閉 / 刪除 ---------- */
export function closeDB() {
  if (dbInstance) {
    try { dbInstance.close(); } catch {}
  }
  dbInstance = null;
  dbPromise = null;
}

export function deleteDatabase() {
  return new Promise((resolve, reject) => {
    closeDB();
    const req = indexedDB.deleteDatabase(DB_NAME);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
    req.onblocked = () => {
      reject(new Error('刪除資料庫被其他分頁阻塞，請先關閉其他分頁'));
    };
  });
}

/* ---------- 通用 Promise 封裝 ---------- */
function requestToPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Transaction aborted'));
  });
}

/**
 * 在指定倉庫執行唯讀/讀寫操作
 * @param {string} storeName
 * @param {'readonly'|'readwrite'} mode
 * @param {(store: IDBObjectStore) => any} fn
 */
export async function withStore(storeName, mode, fn) {
  const db = await openDB();
  const tx = db.transaction(storeName, mode);
  const store = tx.objectStore(storeName);
  const result = fn(store);
  await txDone(tx);
  return result;
}

/**
 * 通用交易封裝：多倉庫
 * @param {string[]} storeNames
 * @param {'readonly'|'readwrite'} mode
 * @param {(tx: IDBTransaction) => any} fn
 */
export async function runTransaction(storeNames, mode, fn) {
  const db = await openDB();
  const tx = db.transaction(storeNames, mode);
  const result = fn(tx);
  await txDone(tx);
  return result;
}

/* ---------- CRUD ---------- */

export async function getAll(storeName) {
  const db = await openDB();
  const tx = db.transaction(storeName, 'readonly');
  const req = tx.objectStore(storeName).getAll();
  const rows = await requestToPromise(req);
  return rows || [];
}

export async function get(storeName, key) {
  const db = await openDB();
  const tx = db.transaction(storeName, 'readonly');
  const req = tx.objectStore(storeName).get(key);
  return requestToPromise(req);
}

export async function put(storeName, row) {
  const db = await openDB();
  const tx = db.transaction(storeName, 'readwrite');
  tx.objectStore(storeName).put(row);
  await txDone(tx);
  return row;
}

export async function bulkPut(storeName, rows) {
  if (!Array.isArray(rows) || rows.length === 0) return 0;
  const db = await openDB();
  const tx = db.transaction(storeName, 'readwrite');
  const store = tx.objectStore(storeName);
  for (const row of rows) store.put(row);
  await txDone(tx);
  return rows.length;
}

export async function remove(storeName, key) {
  const db = await openDB();
  const tx = db.transaction(storeName, 'readwrite');
  tx.objectStore(storeName).delete(key);
  await txDone(tx);
}

export async function clearStore(storeName) {
  const db = await openDB();
  const tx = db.transaction(storeName, 'readwrite');
  tx.objectStore(storeName).clear();
  await txDone(tx);
}

export async function count(storeName) {
  const db = await openDB();
  const tx = db.transaction(storeName, 'readonly');
  const req = tx.objectStore(storeName).count();
  return requestToPromise(req);
}

/* ---------- 依索引查詢 ---------- */

export async function getAllByIndex(storeName, indexName, query) {
  const db = await openDB();
  const tx = db.transaction(storeName, 'readonly');
  const store = tx.objectStore(storeName);
  if (!store.indexNames.contains(indexName)) {
    throw new Error(`索引不存在: ${storeName}.${indexName}`);
  }
  const req = store.index(indexName).getAll(query);
  const rows = await requestToPromise(req);
  return rows || [];
}

export async function getOneByIndex(storeName, indexName, query) {
  const db = await openDB();
  const tx = db.transaction(storeName, 'readonly');
  const store = tx.objectStore(storeName);
  if (!store.indexNames.contains(indexName)) {
    throw new Error(`索引不存在: ${storeName}.${indexName}`);
  }
  const req = store.index(indexName).get(query);
  return requestToPromise(req);
}

/* ---------- 資料庫資訊 ---------- */
export async function getDBInfo() {
  const db = await openDB();
  const stores = Array.from(db.objectStoreNames);
  const counts = {};
  for (const s of stores) {
    try {
      counts[s] = await count(s);
    } catch {
      counts[s] = null;
    }
  }
  return {
    name: db.name,
    version: db.version,
    stores,
    counts,
  };
}

/* ---------- 預設匯出 ---------- */
export default {
  DB_NAME,
  DB_VERSION,
  STORES,
  openDB,
  closeDB,
  deleteDatabase,
  withStore,
  runTransaction,
  getAll,
  get,
  put,
  bulkPut,
  remove,
  clearStore,
  count,
  getAllByIndex,
  getOneByIndex,
  getDBInfo,
};
