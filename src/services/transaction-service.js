/* =========================================================
 * src/services/transaction-service.js — 交易業務邏輯
 * ---------------------------------------------------------
 * 職責：
 *   1. 表單 / 外部輸入 → 完整 record（補匯率、折算基準幣、推導 key）
 *   2. 業務驗證（validators），錯誤以中文訊息拋出
 *   3. 呼叫 repository 落地
 *   4. 提供列表篩選與聚合（聚合本身委派給 models）
 * ========================================================= */

import * as repo from '../db/repositories/transaction-repo.js';
import {
  TransactionModel,
  matchesTransactionFilter,
  summarizeTransactions,
  summarizeByCategory,
  EXPENSE_CATEGORY_TREE,
  INCOME_CATEGORY_TREE,
  getSubcategories,
  UNCATEGORIZED_LABEL,
} from '../domain/models.js';
import { validateTransaction, formatErrorMessages, parseAmountMajorToMinor } from '../utils/validators.js';
import { normalizeCurrencyCode } from '../domain/normalization.js';
import { getRate, getRateSync, toBaseMinor } from './exchange-service.js';
import { BASE_CURRENCY } from '../config/app-config.js';
import { todayISO, monthKeyOf, yearKeyOf } from '../domain/dates.js';

/* ---------- 內部工具 ---------- */
function toMinorFromForm(form) {
  if (Number.isFinite(Number(form.original_amount_minor))) return Math.round(Number(form.original_amount_minor));
  const currency = normalizeCurrencyCode(form.original_currency || form.currency) || BASE_CURRENCY;
  return parseAmountMajorToMinor(form.amount ?? form.original_amount, currency);
}

function throwIfInvalid(record) {
  const result = validateTransaction(record);
  if (!result.ok) {
    throw new Error(formatErrorMessages(result.errors));
  }
  return record;
}

/** 把外部輸入補成可直接落地的 record（不寫入） */
export async function prepareRecord(form = {}) {
  const currency = normalizeCurrencyCode(form.original_currency || form.currency) || BASE_CURRENCY;
  const date = form.date || todayISO();
  const originalMinor = toMinorFromForm({ ...form, original_currency: currency });

  let rate = Number(form.exchange_rate);
  if (!Number.isFinite(rate) || rate <= 0) {
    rate = await getRate(currency, date);
  }

  const model = new TransactionModel({
    ...form,
    date,
    original_currency: currency,
    original_amount_minor: originalMinor,
    exchange_rate: rate,
    base_currency: BASE_CURRENCY,
  });

  return model.toRecord();
}

/* ---------- 寫入 ---------- */
export async function createTransaction(form = {}) {
  const record = await prepareRecord(form);
  throwIfInvalid(record);
  return repo.create(record);
}

export async function bulkCreateTransactions(forms = []) {
  const records = [];
  for (const form of forms) {
    const record = await prepareRecord(form);
    throwIfInvalid(record);
    records.push(record);
  }
  return repo.bulkCreate(records);
}

export async function updateTransaction(id, patch = {}) {
  const existing = await repo.getById(id);
  if (!existing) throw new Error(`找不到交易：${id}`);

  const merged = { ...existing, ...patch };
  const currency = normalizeCurrencyCode(merged.original_currency) || BASE_CURRENCY;
  const amountChanged = patch.amount !== undefined
    || patch.original_amount !== undefined
    || patch.original_amount_minor !== undefined
    || (patch.original_currency && patch.original_currency !== existing.original_currency);

  if (amountChanged) {
    merged.original_amount_minor = toMinorFromForm({ ...merged, original_currency: currency });
  }
  if (patch.exchange_rate === undefined && (amountChanged || patch.date || currency !== existing.original_currency)) {
    merged.exchange_rate = await getRate(currency, merged.date);
  }

  const model = new TransactionModel({ ...merged, id, created_at: existing.created_at });
  const record = throwIfInvalid(model.toRecord());
  return repo.update(id, record);
}

export async function deleteTransaction(id) {
  return repo.softDelete(id);
}

export async function restoreTransaction(id) {
  return repo.restore(id);
}

export async function hardDeleteTransaction(id) {
  return repo.hardDelete(id);
}

/* ---------- 讀取 ---------- */
export async function listTransactions(filter = {}) {
  const rows = await repo.listAll();
  return rows.filter((row) => matchesTransactionFilter(row, filter));
}

export async function getTransaction(id) {
  return repo.getById(id);
}

export async function listCategoriesWithUsage() {
  const rows = await repo.listActive();
  const map = new Map();
  rows.forEach((r) => {
    if (!r.category) return;
    map.set(r.category, (map.get(r.category) || 0) + 1);
  });
  return Array.from(map.entries())
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count);
}

export function getCategoryTree(type = 'expense') {
  return type === 'income' ? INCOME_CATEGORY_TREE : EXPENSE_CATEGORY_TREE;
}

export function getSubcategoriesOf(type, category) {
  return getSubcategories(type, category);
}

/* ---------- 聚合 ---------- */
export async function getSummary(filter = {}, options = {}) {
  const rows = await listTransactions(filter);
  const displayCurrency = normalizeCurrencyCode(options.displayCurrency) || BASE_CURRENCY;
  return summarizeTransactions(rows, { ...options, displayCurrency });
}

export async function getCategoryBreakdown(filter = {}, options = {}) {
  const rows = await listTransactions(filter);
  const displayCurrency = normalizeCurrencyCode(options.displayCurrency) || BASE_CURRENCY;
  return summarizeByCategory(rows, { ...options, displayCurrency });
}

/* ---------- 供 UI 使用的輔助 ---------- */
export function describeTransaction(record) {
  const model = record instanceof TransactionModel ? record : new TransactionModel(record);
  return {
    id: model.id,
    date: model.date,
    typeLabel: model.typeLabel,
    categoryLabel: model.category || UNCATEGORIZED_LABEL,
    subcategoryLabel: model.subcategory || '',
    storeName: model.store_name,
    productName: model.product_name,
    original: model.formattedOriginal,
    base: model.formattedBase,
    channelLabel: model.channelLabel,
    platformLabel: model.platformLabel,
    note: model.note,
    isDeleted: model.isDeleted,
  };
}

export function groupKeyOf(dateStr) {
  return { month_key: monthKeyOf(dateStr), year_key: yearKeyOf(dateStr) };
}

export const fallbackRate = getRateSync;

export default {
  prepareRecord,
  createTransaction,
  bulkCreateTransactions,
  updateTransaction,
  deleteTransaction,
  restoreTransaction,
  hardDeleteTransaction,
  listTransactions,
  getTransaction,
  listCategoriesWithUsage,
  getCategoryTree,
  getSubcategoriesOf,
  getSummary,
  getCategoryBreakdown,
  describeTransaction,
  groupKeyOf,
};
