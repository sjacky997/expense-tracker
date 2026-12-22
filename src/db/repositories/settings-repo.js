/* =========================================================
 * src/db/repositories/settings-repo.js — 設定倉庫
 * ---------------------------------------------------------
 * settings 屬擴充倉庫；不存在時退回 localStorage，
 * 讓「顯示幣 / 匯率 / 上次備份時間」在 DB v2 也能運作。
 * ========================================================= */

import { getAll, get, put, remove, bulkPut, clearStore, openDB } from '../db.js';
import { STORES } from '../schema.js';

export const STORE_NAME = STORES.SETTINGS;
export const LS_PREFIX = 'expense_tracker_setting:';

export async function isAvailable() {
  const db = await openDB();
  return db.objectStoreNames.contains(STORE_NAME);
}

function lsKey(key) {
  return `${LS_PREFIX}${key}`;
}

function readLocal(key, fallback) {
  try {
    const raw = localStorage.getItem(lsKey(key));
    return raw === null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeLocal(key, value) {
  try {
    localStorage.setItem(lsKey(key), JSON.stringify(value));
  } catch {
    /* 配額滿了就放棄，不影響主流程 */
  }
}

export async function getAllSettings() {
  if (!(await isAvailable())) {
    const out = {};
    try {
      for (let i = 0; i < localStorage.length; i += 1) {
        const k = localStorage.key(i);
        if (k && k.startsWith(LS_PREFIX)) out[k.slice(LS_PREFIX.length)] = readLocal(k.slice(LS_PREFIX.length), null);
      }
    } catch { /* ignore */ }
    return out;
  }
  const rows = await getAll(STORE_NAME);
  return rows.reduce((acc, row) => { acc[row.key] = row.value; return acc; }, {});
}

export async function getSetting(key, fallback = null) {
  if (!key) return fallback;
  if (!(await isAvailable())) return readLocal(key, fallback);
  const row = await get(STORE_NAME, key);
  return row ? row.value : fallback;
}

export async function setSetting(key, value) {
  if (!key) throw new Error('設定 key 不可為空');
  if (!(await isAvailable())) {
    writeLocal(key, value);
    return { key, value };
  }
  const record = { key, value, updated_at: new Date().toISOString() };
  await put(STORE_NAME, record);
  return record;
}

export async function setManySettings(entries = {}) {
  const keys = Object.keys(entries);
  if (!keys.length) return 0;
  if (!(await isAvailable())) {
    keys.forEach((k) => writeLocal(k, entries[k]));
    return keys.length;
  }
  const now = new Date().toISOString();
  await bulkPut(STORE_NAME, keys.map((k) => ({ key: k, value: entries[k], updated_at: now })));
  return keys.length;
}

export async function removeSetting(key) {
  if (!key) return;
  if (!(await isAvailable())) {
    try { localStorage.removeItem(lsKey(key)); } catch { /* ignore */ }
    return;
  }
  await remove(STORE_NAME, key);
}

export async function clearSettings() {
  if (!(await isAvailable())) {
    try {
      const keys = [];
      for (let i = 0; i < localStorage.length; i += 1) {
        const k = localStorage.key(i);
        if (k && k.startsWith(LS_PREFIX)) keys.push(k);
      }
      keys.forEach((k) => localStorage.removeItem(k));
    } catch { /* ignore */ }
    return;
  }
  await clearStore(STORE_NAME);
}

export default {
  STORE_NAME,
  LS_PREFIX,
  isAvailable,
  getAllSettings,
  getSetting,
  setSetting,
  setManySettings,
  removeSetting,
  clearSettings,
};
