/* =========================================================
 * src/db/repositories/price-repo.js — 物價觀察倉庫
 * ---------------------------------------------------------
 * 只做資料存取。單位價格、可比價鍵的計算屬於 normalization / service。
 * ========================================================= */

import { getAll, get, put, bulkPut, remove, count, getAllByIndex, clearStore } from '../db.js';
import { STORES, validateRecord } from '../schema.js';
import { PriceObservationModel } from '../../domain/models.js';
import { sortByDateDesc } from '../../domain/dates.js';
import { warn } from '../../utils/logger.js';

export const STORE_NAME = STORES.PRICE_OBSERVATIONS;

function toRecord(input) {
  const model = input instanceof PriceObservationModel ? input : new PriceObservationModel(input);
  return model.toRecord();
}

function assertRecord(record) {
  const res = validateRecord(STORE_NAME, record);
  if (!res.ok) {
    const parts = [];
    if (res.missing?.length) parts.push(`缺少欄位 ${res.missing.join('、')}`);
    if (res.invalidIntegers?.length) parts.push(`非整數欄位 ${res.invalidIntegers.map((x) => x.key).join('、')}`);
    throw new Error(`物價紀錄驗證失敗：${parts.join('；') || '未知原因'}`);
  }
  return record;
}

async function byIndex(indexName, query) {
  try {
    return await getAllByIndex(STORE_NAME, indexName, query);
  } catch (err) {
    warn('[price-repo] 索引查詢失敗，改用記憶體過濾', indexName, err && err.message);
    const rows = await getAll(STORE_NAME);
    return rows.filter((row) => row[indexName] === query);
  }
}

/* ---------- 讀取 ---------- */
export async function listAll() {
  return sortByDateDesc(await getAll(STORE_NAME));
}

export async function listActive() {
  return (await listAll()).filter((r) => !r.deleted_at);
}

export async function getById(id) {
  if (!id) return null;
  return (await get(STORE_NAME, id)) || null;
}

export async function listByProduct(productId) {
  const rows = await byIndex('product_id', productId);
  return sortByDateDesc(rows.filter((r) => !r.deleted_at));
}

export async function listByStore(storeId) {
  const rows = await byIndex('store_id', storeId);
  return sortByDateDesc(rows.filter((r) => !r.deleted_at));
}

export async function listByCountry(countryCode) {
  const rows = await byIndex('country_code', countryCode);
  return sortByDateDesc(rows.filter((r) => !r.deleted_at));
}

export async function listByMonth(monthKey) {
  const rows = await byIndex('month_key', monthKey);
  return sortByDateDesc(rows.filter((r) => !r.deleted_at));
}

export async function listByYear(yearKey) {
  const rows = await byIndex('year_key', yearKey);
  return sortByDateDesc(rows.filter((r) => !r.deleted_at));
}

export async function countActive() {
  return (await listActive()).length;
}

export async function totalCount() {
  return count(STORE_NAME);
}

/* ---------- 寫入 ---------- */
export async function create(input) {
  const record = assertRecord(toRecord(input));
  await put(STORE_NAME, record);
  return record;
}

export async function bulkCreate(inputs = []) {
  const records = inputs.map((input) => assertRecord(toRecord(input)));
  await bulkPut(STORE_NAME, records);
  return records;
}

export async function update(id, patch = {}) {
  const existing = await getById(id);
  if (!existing) throw new Error(`找不到物價紀錄：${id}`);
  const merged = new PriceObservationModel({
    ...existing,
    ...patch,
    id,
    created_at: existing.created_at,
    updated_at: new Date().toISOString(),
  }).toRecord();
  assertRecord(merged);
  await put(STORE_NAME, merged);
  return merged;
}

export async function softDelete(id) {
  return update(id, { deleted_at: new Date().toISOString() });
}

export async function restore(id) {
  return update(id, { deleted_at: null });
}

export async function hardDelete(id) {
  await remove(STORE_NAME, id);
}

export async function replaceAll(records = []) {
  await clearStore(STORE_NAME);
  const rows = records.map((r) => toRecord(r));
  await bulkPut(STORE_NAME, rows);
  return rows.length;
}

export default {
  STORE_NAME,
  listAll,
  listActive,
  getById,
  listByProduct,
  listByStore,
  listByCountry,
  listByMonth,
  listByYear,
  countActive,
  totalCount,
  create,
  bulkCreate,
  update,
  softDelete,
  restore,
  hardDelete,
  replaceAll,
};
