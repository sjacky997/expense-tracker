/* =========================================================
 * src/services/price-service.js — 物價觀察業務邏輯
 * ---------------------------------------------------------
 * 錄入物價時自動處理兩件事：
 *   1. 商品 findOrCreate（名稱 + 規格 + 單位 去重）
 *   2. 店鋪 findOrCreate（名稱 + 國家 去重）
 * 並依規格計算「每單位價格」，讓 1L 與 500ml 可以比較。
 * ========================================================= */

import * as repo from '../db/repositories/price-repo.js';
import * as productRepo from '../db/repositories/product-repo.js';
import * as storeRepo from '../db/repositories/store-repo.js';
import {
  PriceObservationModel,
  matchesPriceFilter,
} from '../domain/models.js';
import { validatePriceObservation, formatErrorMessages, parseAmountMajorToMinor } from '../utils/validators.js';
import { normalizeCurrencyCode, parseSpec, computeUnitPrice, formatUnitPrice } from '../domain/normalization.js';
import { getRate } from './exchange-service.js';
import { BASE_CURRENCY } from '../config/app-config.js';
import { DEFAULT_COUNTRY } from '../config/constants.js';
import { todayISO } from '../domain/dates.js';

function throwIfInvalid(record) {
  const result = validatePriceObservation(record);
  if (!result.ok) throw new Error(formatErrorMessages(result.errors));
  return record;
}

function priceMinorFromForm(form) {
  if (Number.isFinite(Number(form.original_amount_minor))) return Math.round(Number(form.original_amount_minor));
  const currency = normalizeCurrencyCode(form.original_currency || form.currency) || BASE_CURRENCY;
  return parseAmountMajorToMinor(form.price ?? form.amount ?? form.original_amount, currency);
}

/** 補齊 record（商品 / 店鋪 / 匯率 / 單位價格），不寫入 */
export async function prepareRecord(form = {}) {
  const currency = normalizeCurrencyCode(form.original_currency || form.currency) || BASE_CURRENCY;
  const date = form.date || todayISO();
  const countryCode = String(form.country_code || form.country || DEFAULT_COUNTRY).toUpperCase();

  const product = await productRepo.findOrCreate({
    name: form.product_name ?? form.product,
    spec: form.product_spec ?? form.spec,
    unit: form.product_unit ?? form.unit,
    category: form.product_category,
  });

  const store = await storeRepo.findOrCreate({
    name: form.store_name ?? form.store,
    country_code: countryCode,
  });

  let rate = Number(form.exchange_rate);
  if (!Number.isFinite(rate) || rate <= 0) rate = await getRate(currency, date);

  const model = new PriceObservationModel({
    ...form,
    date,
    product_id: product.id,
    product_name: product.name,
    product_spec: product.spec,
    product_unit: product.unit,
    store_id: store.id,
    store_name: store.name,
    country_code: store.country_code || countryCode,
    original_currency: currency,
    original_amount_minor: priceMinorFromForm({ ...form, original_currency: currency }),
    exchange_rate: rate,
    base_currency: BASE_CURRENCY,
  });

  return model.toRecord();
}

export async function createPriceObservation(form = {}) {
  const record = throwIfInvalid(await prepareRecord(form));
  return repo.create(record);
}

export async function bulkCreatePriceObservations(forms = []) {
  const records = [];
  for (const form of forms) records.push(throwIfInvalid(await prepareRecord(form)));
  return repo.bulkCreate(records);
}

export async function updatePriceObservation(id, patch = {}) {
  const existing = await repo.getById(id);
  if (!existing) throw new Error(`找不到物價紀錄：${id}`);
  const model = new PriceObservationModel({
    ...existing,
    ...patch,
    id,
    created_at: existing.created_at,
  });
  const record = throwIfInvalid(model.toRecord());
  return repo.update(id, record);
}

export async function deletePriceObservation(id) {
  return repo.softDelete(id);
}

export async function restorePriceObservation(id) {
  return repo.restore(id);
}

export async function listPriceObservations(filter = {}) {
  const rows = await repo.listAll();
  return rows.filter((row) => matchesPriceFilter(row, filter));
}

export async function getPriceObservation(id) {
  return repo.getById(id);
}

export async function listProducts() {
  return productRepo.listAll();
}

export async function listStores() {
  return storeRepo.listAll();
}

/** 依規格計算單位價格（顯示用） */
export function unitPriceOf(record = {}, options = {}) {
  const spec = parseSpec(record.product_spec || '', record.product_unit || '');
  const unitPrice = computeUnitPrice(record.base_amount_minor || 0, spec, { baseCurrency: BASE_CURRENCY });
  if (!unitPrice) return null;
  return {
    ...unitPrice,
    formatted: formatUnitPrice(unitPrice, { currency: BASE_CURRENCY }),
  };
}

/** 同一商品在各地的可比價鍵 */
export function comparableKeyOf(record = {}) {
  return [record.product_name || '', record.product_spec || '', record.product_unit || ''].join('|');
}

export default {
  prepareRecord,
  createPriceObservation,
  bulkCreatePriceObservations,
  updatePriceObservation,
  deletePriceObservation,
  restorePriceObservation,
  listPriceObservations,
  getPriceObservation,
  listProducts,
  listStores,
  unitPriceOf,
  comparableKeyOf,
};
