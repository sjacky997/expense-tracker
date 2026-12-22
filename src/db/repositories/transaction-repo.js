/* =========================================================
 * src/db/repositories/transaction-repo.js — 交易倉庫
 * ---------------------------------------------------------
 * 只做「資料存取」：不驗證業務規則、不折算、不聚合。
 * 回傳的都是可持久化的扁平 record（由 TransactionModel 產生）。
 * ========================================================= */

import { getAll, get, put, bulkPut, remove, count, getAllByIndex, clearStore } from '../db.js';
import { STORES, validateRecord } from '../schema.js';
import { TransactionModel } from '../../domain/models.js';
import { sortByDateDesc } from '../../domain/dates.js';
import { warn } from '../../utils/logger.js';

export const STORE_NAME = STORES.TRANSACTIONS;

/* ---------- 內部工具 ---------- */
function toRecord(input) {
  const model = input instanceof TransactionModel ? input : new TransactionModel(input);
  return model.toRecord();
}

function assertRecord(record) {
  const res = validateRecord(STORE_NAME, record);
  if (!res.ok) {
    const parts = [];
    if (res.missing?.length) parts.push(`缺少欄位 ${res.missing.join('、')}`);
    if (res.invalidEnums?.length) parts.push(`列舉值不合法 ${res.invalidEnums.map((x) => x.key).join('、')}`);
    if (res.invalidIntegers?.length) parts.push(`非整數欄位 ${res.invalidIntegers.map((x) => x.key).join('、')}`);
    throw new Error(`交易紀錄驗證失敗：${parts.join('；') || '未知原因'}`);
  }
  return record;
}

async function byIndex(indexName, query) {
  try {
    return await getAllByIndex(STORE_NAME, indexName, query);
  } catch (err) {
    // 舊資料庫可能沒有這個索引（例如早期版本沒有 category），退回記憶體過濾
    warn('[transaction-repo] 索引查詢失敗，改用記憶體過濾', indexName, err && err.message);
    const rows = await getAll(STORE_NAME);
    return rows.filter((row) => row[indexName] === query);
  }
}

/* ---------- 讀取 ---------- */
export async function listAll() {
  const rows = await getAll(STORE_NAME);
  return sortByDateDesc(rows);
}

export async function listActive() {
  return (await listAll()).filter((r) => !r.deleted_at);
}

export async function listDeleted() {
  return (await listAll()).filter((r) => !!r.deleted_at);
}

export async function getById(id) {
  if (!id) return null;
  const row = await get(STORE_NAME, id);
  return row || null;
}

export async function listByMonth(monthKey, options = {}) {
  const { includeDeleted = false } = options;
  const rows = await byIndex('month_key', monthKey);
  const list = includeDeleted ? rows : rows.filter((r) => !r.deleted_at);
  return sortByDateDesc(list);
}

export async function listByYear(yearKey, options = {}) {
  const { includeDeleted = false } = options;
  const rows = await byIndex('year_key', yearKey);
  const list = includeDeleted ? rows : rows.filter((r) => !r.deleted_at);
  return sortByDateDesc(list);
}

export async function listByType(type, options = {}) {
  const { includeDeleted = false } = options;
  const rows = await byIndex('type', type);
  const list = includeDeleted ? rows : rows.filter((r) => !r.deleted_at);
  return sortByDateDesc(list);
}

export async function listByCategory(category, options = {}) {
  const { includeDeleted = false } = options;
  const rows = await byIndex('category', category);
  const list = includeDeleted ? rows : rows.filter((r) => !r.deleted_at);
  return sortByDateDesc(list);
}

export async function listByDateRange(startISO, endISO, options = {}) {
  const { includeDeleted = false } = options;
  const rows = await getAll(STORE_NAME);
  return sortByDateDesc(
    rows.filter((r) => {
      if (!includeDeleted && r.deleted_at) return false;
      if (startISO && r.date < startISO) return false;
      if (endISO && r.date > endISO) return false;
      return true;
    })
  );
}

export async function countActive() {
  const rows = await listActive();
  return rows.length;
}

export async function listCategories() {
  const rows = await listActive();
  const set = new Set();
  rows.forEach((r) => { if (r.category) set.add(r.category); });
  return Array.from(set).sort();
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
  if (!existing) throw new Error(`找不到交易：${id}`);
  const merged = new TransactionModel({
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

export async function totalCount() {
  return count(STORE_NAME);
}

export default {
  STORE_NAME,
  listAll,
  listActive,
  listDeleted,
  getById,
  listByMonth,
  listByYear,
  listByType,
  listByCategory,
  listByDateRange,
  countActive,
  listCategories,
  create,
  bulkCreate,
  update,
  softDelete,
  restore,
  hardDelete,
  replaceAll,
  totalCount,
};
