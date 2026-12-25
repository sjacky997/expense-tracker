// IndexedDB 連線與通用 CRUD 封裝。
import { DB_NAME, DB_VERSION, STORES } from "./schema.js";
import { runMigrations } from "./migrations.js";

let dbPromise = null;

function promisify(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = req.result;
      for (const store of STORES) {
        if (!db.objectStoreNames.contains(store.name)) {
          const os = db.createObjectStore(store.name, { keyPath: store.keyPath });
          for (const idx of store.indexes || []) {
            os.createIndex(idx.keyPath, idx.keyPath, { unique: false });
          }
        }
      }
      runMigrations(db, e.oldVersion, e.newVersion);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function getStore(store, mode) {
  const db = await openDB();
  return db.transaction(store, mode).objectStore(store);
}

export async function getAll(store) {
  return promisify((await getStore(store, "readonly")).getAll());
}

export async function get(store, id) {
  return promisify((await getStore(store, "readonly")).get(id));
}

export async function put(store, record) {
  return promisify((await getStore(store, "readwrite")).put(record));
}

export async function bulkPut(store, records) {
  const s = await getStore(store, "readwrite");
  for (const r of records) s.put(r);
  return records.length;
}

export async function remove(store, id) {
  return promisify((await getStore(store, "readwrite")).delete(id));
}

export async function clearStore(store) {
  return promisify((await getStore(store, "readwrite")).clear());
}
