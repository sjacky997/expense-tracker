/* =========================================================
 * src/db/repositories/product-repo.js — 商品倉庫
 * ---------------------------------------------------------
 * 商品的唯一性由「名稱 + 規格 + 單位」決定（normalize 後比較），
 * findOrCreate 是物價錄入的主要入口，避免商品重複爆量。
 * ========================================================= */

import { getAll, get, put, remove, bulkPut } from '../db.js';
import { STORES, createProductRecord } from '../schema.js';
import { generateUUID } from '../../domain/ids.js';
import { productExactKey, normalizeProductName, normalizeProductNameKey } from '../../domain/normalization.js';

export const STORE_NAME = STORES.PRODUCTS;

function normalize(input = {}) {
  return {
    name: normalizeProductName(input.name || input.product_name || ''),
    spec: String(input.spec ?? input.product_spec ?? '').trim(),
    unit: String(input.unit ?? input.product_unit ?? '').trim(),
    category: String(input.category || '').trim(),
  };
}

export async function listAll() {
  const rows = await getAll(STORE_NAME);
  return rows.sort((a, b) => String(a.name).localeCompare(String(b.name), 'zh-Hant'));
}

export async function getById(id) {
  if (!id) return null;
  return (await get(STORE_NAME, id)) || null;
}

export async function findByKey(name, spec = '', unit = '') {
  const rows = await getAll(STORE_NAME);
  const target = productExactKey({ name, spec, unit });
  return rows.find((r) => productExactKey(r) === target) || null;
}

export async function findOrCreate(input = {}) {
  const data = normalize(input);
  if (!data.name) throw new Error('商品名稱不可為空');

  const existing = await findByKey(data.name, data.spec, data.unit);
  if (existing) {
    // 補上分類（若原本沒有）
    if (!existing.category && data.category) {
      const updated = { ...existing, category: data.category, updated_at: new Date().toISOString() };
      await put(STORE_NAME, updated);
      return updated;
    }
    return existing;
  }

  const record = createProductRecord({ ...data, id: generateUUID() });
  await put(STORE_NAME, record);
  return record;
}

export async function update(id, patch = {}) {
  const existing = await getById(id);
  if (!existing) throw new Error(`找不到商品：${id}`);
  const data = normalize({ ...existing, ...patch });
  const merged = {
    ...existing,
    ...data,
    id,
    created_at: existing.created_at,
    updated_at: new Date().toISOString(),
  };
  await put(STORE_NAME, merged);
  return merged;
}

export async function hardDelete(id) {
  await remove(STORE_NAME, id);
}

export async function search(keyword) {
  const k = normalizeProductNameKey(keyword);
  const rows = await listAll();
  if (!k) return rows;
  return rows.filter((r) => normalizeProductNameKey(r.name).includes(k));
}

export async function replaceAll(records = []) {
  await bulkPut(STORE_NAME, records.map((r) => createProductRecord(r)));
  return records.length;
}

export default {
  STORE_NAME,
  listAll,
  getById,
  findByKey,
  findOrCreate,
  update,
  hardDelete,
  search,
  replaceAll,
};
