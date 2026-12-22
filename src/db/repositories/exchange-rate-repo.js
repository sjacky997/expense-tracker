/* =========================================================
 * src/db/repositories/exchange-rate-repo.js — 匯率倉庫
 * ---------------------------------------------------------
 * rate 方向：1 單位 quote_currency = rate 單位 base_currency（HKD）。
 * exchange_rates 同屬擴充倉庫：不存在時讀取回傳空陣列，
 * 由 exchange-service 退回 localStorage 與預設匯率。
 * ========================================================= */

import { getAll, get, put, remove, bulkPut, openDB } from '../db.js';
import { STORES, BASE_CURRENCY, createExchangeRateRecord } from '../schema.js';
import { generateUUID } from '../../domain/ids.js';

export const STORE_NAME = STORES.EXCHANGE_RATES;

export async function isAvailable() {
  const db = await openDB();
  return db.objectStoreNames.contains(STORE_NAME);
}

export async function listAll() {
  if (!(await isAvailable())) return [];
  const rows = await getAll(STORE_NAME);
  return rows.sort((a, b) => String(b.date).localeCompare(String(a.date)));
}

export async function getById(id) {
  if (!id || !(await isAvailable())) return null;
  return (await get(STORE_NAME, id)) || null;
}

/**
 * 取得某幣別在指定日期（含）之前最新的一筆匯率
 * @param {string} quoteCurrency
 * @param {string} [onOrBeforeISO] 省略時取最新
 */
export async function getLatest(quoteCurrency, onOrBeforeISO = '') {
  const quote = String(quoteCurrency || '').toUpperCase();
  if (!quote) return null;
  const rows = (await listAll()).filter((r) => String(r.quote_currency).toUpperCase() === quote);
  if (!rows.length) return null;
  if (!onOrBeforeISO) return rows[0];
  const matched = rows.find((r) => !r.date || r.date <= onOrBeforeISO);
  return matched || null;
}

export async function listByQuote(quoteCurrency) {
  const quote = String(quoteCurrency || '').toUpperCase();
  return (await listAll()).filter((r) => String(r.quote_currency).toUpperCase() === quote);
}

export async function save(input = {}) {
  if (!(await isAvailable())) {
    throw new Error('exchange_rates 倉庫尚未建立：需升 DB_VERSION 並在 upgrade 中建立後才能寫入');
  }
  const record = createExchangeRateRecord({
    ...input,
    base_currency: input.base_currency || BASE_CURRENCY,
    quote_currency: String(input.quote_currency || BASE_CURRENCY).toUpperCase(),
    id: input.id || generateUUID(),
  });
  await put(STORE_NAME, record);
  return record;
}

export async function saveMany(records = []) {
  if (!(await isAvailable())) {
    throw new Error('exchange_rates 倉庫尚未建立：需升 DB_VERSION 並在 upgrade 中建立後才能寫入');
  }
  const rows = records.map((r) => createExchangeRateRecord({
    ...r,
    id: r.id || generateUUID(),
    base_currency: r.base_currency || BASE_CURRENCY,
    quote_currency: String(r.quote_currency || BASE_CURRENCY).toUpperCase(),
  }));
  await bulkPut(STORE_NAME, rows);
  return rows.length;
}

export async function hardDelete(id) {
  if (!(await isAvailable())) return;
  await remove(STORE_NAME, id);
}

export default {
  STORE_NAME,
  isAvailable,
  listAll,
  getById,
  getLatest,
  listByQuote,
  save,
  saveMany,
  hardDelete,
};
