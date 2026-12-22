/* =========================================================
 * src/db/repositories/country-repo.js — 國家 / 地區倉庫
 * ---------------------------------------------------------
 * countries 屬於「擴充倉庫」：DB v2 的核心建立流程不包含它，
 * 因此這個 repo 對「倉庫不存在」必須優雅降級：
 *   - 讀取 → 回傳常數表
 *   - 寫入 → 自動嘗試建立？不行（IndexedDB 只能靠版本升級建倉庫），
 *            所以寫入會明確報錯，由呼叫端決定是否忽略。
 * ========================================================= */

import { getAll, get, put, remove, bulkPut, openDB } from '../db.js';
import { STORES } from '../schema.js';
import { COUNTRY_NAME_ZH, COUNTRY_CODES } from '../../config/constants.js';

export const STORE_NAME = STORES.COUNTRIES;

export async function isAvailable() {
  const db = await openDB();
  return db.objectStoreNames.contains(STORE_NAME);
}

function fromConstants() {
  return COUNTRY_CODES.map((code) => ({ code, name: COUNTRY_NAME_ZH[code] || code }));
}

export async function listAll() {
  if (!(await isAvailable())) return fromConstants();
  const rows = await getAll(STORE_NAME);
  return rows.sort((a, b) => String(a.name).localeCompare(String(b.name), 'zh-Hant'));
}

export async function getByCode(code) {
  const key = String(code || '').toUpperCase();
  if (!key) return null;
  if (!(await isAvailable())) {
    return COUNTRY_NAME_ZH[key] ? { code: key, name: COUNTRY_NAME_ZH[key] } : null;
  }
  return (await get(STORE_NAME, key)) || null;
}

export async function upsert(input = {}) {
  if (!(await isAvailable())) {
    throw new Error('countries 倉庫尚未建立：需升 DB_VERSION 並在 upgrade 中建立後才能寫入');
  }
  const code = String(input.code || '').toUpperCase();
  if (!code) throw new Error('國家代碼不可為空');
  const record = { code, name: String(input.name || COUNTRY_NAME_ZH[code] || code) };
  await put(STORE_NAME, record);
  return record;
}

export async function bulkUpsert(records = []) {
  if (!(await isAvailable())) {
    throw new Error('countries 倉庫尚未建立：需升 DB_VERSION 並在 upgrade 中建立後才能寫入');
  }
  const rows = records.map((r) => ({
    code: String(r.code || '').toUpperCase(),
    name: String(r.name || COUNTRY_NAME_ZH[String(r.code || '').toUpperCase()] || r.code || ''),
  })).filter((r) => r.code);
  await bulkPut(STORE_NAME, rows);
  return rows.length;
}

export async function seedDefaults() {
  return bulkUpsert(fromConstants());
}

export async function hardDelete(code) {
  if (!(await isAvailable())) return;
  await remove(STORE_NAME, String(code || '').toUpperCase());
}

export default {
  STORE_NAME,
  isAvailable,
  listAll,
  getByCode,
  upsert,
  bulkUpsert,
  seedDefaults,
  hardDelete,
};
