/* =========================================================
 * src/db/repositories/store-repo.js — 店鋪倉庫
 * ---------------------------------------------------------
 * 唯一性：名稱 + 國家/地區（同名店在不同國家視為不同店）。
 * ========================================================= */

import { getAll, get, put, remove, bulkPut } from '../db.js';
import { STORES, createStoreRecord } from '../schema.js';
import { generateUUID } from '../../domain/ids.js';
import { normalizeStoreName, normalizeStoreNameKey, normalizeCountryCode } from '../../domain/normalization.js';
import { DEFAULT_COUNTRY } from '../../config/constants.js';

export const STORE_NAME = STORES.STORES;

function normalize(input = {}) {
  return {
    name: normalizeStoreName(input.name || input.store_name || ''),
    country_code: normalizeCountryCode(input.country_code || input.country || DEFAULT_COUNTRY),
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

export async function findByKey(name, countryCode = DEFAULT_COUNTRY) {
  const rows = await getAll(STORE_NAME);
  const targetName = normalizeStoreNameKey(name);
  const targetCountry = normalizeCountryCode(countryCode);
  return rows.find(
    (r) => normalizeStoreNameKey(r.name) === targetName && normalizeCountryCode(r.country_code) === targetCountry
  ) || null;
}

export async function findOrCreate(input = {}) {
  const data = normalize(input);
  if (!data.name) throw new Error('店名不可為空');

  const existing = await findByKey(data.name, data.country_code);
  if (existing) return existing;

  const record = createStoreRecord({ ...data, id: generateUUID() });
  await put(STORE_NAME, record);
  return record;
}

export async function update(id, patch = {}) {
  const existing = await getById(id);
  if (!existing) throw new Error(`找不到店鋪：${id}`);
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

export async function listByCountry(countryCode) {
  const code = normalizeCountryCode(countryCode);
  return (await listAll()).filter((r) => normalizeCountryCode(r.country_code) === code);
}

export async function hardDelete(id) {
  await remove(STORE_NAME, id);
}

export async function search(keyword) {
  const k = normalizeStoreNameKey(keyword);
  const rows = await listAll();
  if (!k) return rows;
  return rows.filter((r) => normalizeStoreNameKey(r.name).includes(k));
}

export async function replaceAll(records = []) {
  await bulkPut(STORE_NAME, records.map((r) => createStoreRecord(r)));
  return records.length;
}

export default {
  STORE_NAME,
  listAll,
  getById,
  findByKey,
  findOrCreate,
  update,
  listByCountry,
  hardDelete,
  search,
  replaceAll,
};
