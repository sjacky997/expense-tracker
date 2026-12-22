/* =========================================================
 * src/services/dashboard-service.js — 聚合與圖表資料
 * ---------------------------------------------------------
 * 設計原則：
 *   - 純函式（buildXxxSeries）只吃「紀錄陣列」，不碰 IndexedDB，
 *     方便單元測試，也方便之後換資料來源（方案二 / 三）。
 *   - loadXxxDashboard 才負責讀取資料 + 呼叫純函式。
 *   - 金額一律換成「顯示幣的最小單位」，圖表與摘要卡共用同一份數字。
 * ========================================================= */

import * as repo from '../db/repositories/transaction-repo.js';
import { TransactionModel, summarizeTransactions, summarizeByCategory } from '../domain/models.js';
import { toDisplayMinor } from './exchange-service.js';
import { BASE_CURRENCY, DEFAULT_DISPLAY_CURRENCY } from '../config/app-config.js';
import {
  todayISO,
  currentMonthKey,
  currentYearKey,
  rangeOfMonth,
  rangeOfYear,
  monthKeyOf,
  yearKeyOf,
} from '../domain/dates.js';

function activeRows(rows = [], includeDeleted = false) {
  return includeDeleted ? rows : rows.filter((r) => !r.deleted_at);
}

function toModels(rows = []) {
  return rows.map((r) => (r instanceof TransactionModel ? r : new TransactionModel(r)));
}

/* ---------- 月視圖：按日 ---------- */
export function buildDailySeries(rows = [], options = {}) {
  const {
    monthKey = currentMonthKey(),
    displayCurrency = DEFAULT_DISPLAY_CURRENCY,
    includeDeleted = false,
  } = options;

  const { days } = rangeOfMonth(monthKey);
  const labels = Array.from({ length: days }, (_, i) => String(i + 1).padStart(2, '0'));
  const income = new Array(days).fill(0);
  const expense = new Array(days).fill(0);

  toModels(activeRows(rows, includeDeleted))
    .filter((tx) => tx.month_key === monthKey && tx.date)
    .forEach((tx) => {
      const dayIndex = Number(tx.date.slice(8, 10)) - 1;
      if (dayIndex < 0 || dayIndex >= days) return;
      const amount = tx.toDisplayMinor(displayCurrency);
      if (tx.isIncome) income[dayIndex] += amount;
      else expense[dayIndex] += amount;
    });

  const net = income.map((v, i) => v - expense[i]);
  const monthRows = activeRows(rows, includeDeleted).filter((r) => r.month_key === monthKey);

  return {
    view: 'month',
    key: monthKey,
    currency: displayCurrency,
    labels,
    income,
    expense,
    net,
    totals: summarizeTransactions(monthRows, { displayCurrency }),
  };
}

/* ---------- 年視圖：按月 ---------- */
export function buildMonthlySeries(rows = [], options = {}) {
  const {
    yearKey = currentYearKey(),
    displayCurrency = DEFAULT_DISPLAY_CURRENCY,
    includeDeleted = false,
  } = options;

  const { months } = rangeOfYear(yearKey);
  const labels = months.map((m) => `${Number(m.slice(5, 7))} 月`);
  const income = new Array(12).fill(0);
  const expense = new Array(12).fill(0);

  toModels(activeRows(rows, includeDeleted))
    .filter((tx) => tx.year_key === yearKey)
    .forEach((tx) => {
      const idx = Number(String(tx.month_key).slice(5, 7)) - 1;
      if (idx < 0 || idx > 11) return;
      const amount = tx.toDisplayMinor(displayCurrency);
      if (tx.isIncome) income[idx] += amount;
      else expense[idx] += amount;
    });

  const yearRows = activeRows(rows, includeDeleted).filter((r) => r.year_key === yearKey);

  return {
    view: 'year',
    key: yearKey,
    currency: displayCurrency,
    labels,
    income,
    expense,
    net: income.map((v, i) => v - expense[i]),
    totals: summarizeTransactions(yearRows, { displayCurrency }),
  };
}

/* ---------- 支出分類（環形圖） ---------- */
export function buildCategorySeries(rows = [], options = {}) {
  const {
    type = 'expense',
    displayCurrency = DEFAULT_DISPLAY_CURRENCY,
    includeDeleted = false,
    topN = 8,
  } = options;

  const items = summarizeByCategory(activeRows(rows, includeDeleted), { type, displayCurrency });
  const top = items.slice(0, topN);
  const rest = items.slice(topN);
  const otherMinor = rest.reduce((sum, item) => sum + item.amountMinor, 0);

  const labels = top.map((item) => item.category);
  const values = top.map((item) => item.amountMinor);

  if (otherMinor > 0) {
    labels.push('其他');
    values.push(otherMinor);
  }

  return {
    type,
    currency: displayCurrency,
    labels,
    values,
    items,
    totalMinor: items.reduce((sum, item) => sum + item.amountMinor, 0),
  };
}

/* ---------- 讀取 + 組合 ---------- */
export async function loadMonthDashboard(options = {}) {
  const monthKey = options.monthKey || currentMonthKey();
  const displayCurrency = options.displayCurrency || DEFAULT_DISPLAY_CURRENCY;
  const rows = await repo.listByMonth(monthKey, { includeDeleted: false });

  return {
    monthKey,
    displayCurrency,
    rows,
    summary: summarizeTransactions(rows, { displayCurrency }),
    series: buildDailySeries(rows, { monthKey, displayCurrency }),
    categories: buildCategorySeries(rows, { type: 'expense', displayCurrency }),
  };
}

export async function loadYearDashboard(options = {}) {
  const yearKey = options.yearKey || currentYearKey();
  const displayCurrency = options.displayCurrency || DEFAULT_DISPLAY_CURRENCY;
  const rows = await repo.listByYear(yearKey, { includeDeleted: false });

  return {
    yearKey,
    displayCurrency,
    rows,
    summary: summarizeTransactions(rows, { displayCurrency }),
    series: buildMonthlySeries(rows, { yearKey, displayCurrency }),
    categories: buildCategorySeries(rows, { type: 'expense', displayCurrency }),
  };
}

/** 摘要卡：月份 / 年份都能用 */
export async function loadSummary(options = {}) {
  const { monthKey = '', yearKey = '', displayCurrency = DEFAULT_DISPLAY_CURRENCY } = options;
  let rows = [];
  if (monthKey) rows = await repo.listByMonth(monthKey, { includeDeleted: false });
  else if (yearKey) rows = await repo.listByYear(yearKey, { includeDeleted: false });
  else rows = await repo.listActive();

  return summarizeTransactions(rows, { displayCurrency });
}

/** 目前可選的月份 / 年份（依實際資料，最多 24 / 6 筆） */
export async function listAvailablePeriods() {
  const rows = await repo.listActive();
  const months = Array.from(new Set(rows.map((r) => r.month_key).filter(Boolean))).sort().reverse();
  const years = Array.from(new Set(rows.map((r) => r.year_key).filter(Boolean))).sort().reverse();
  const current = { month: currentMonthKey(), year: currentYearKey(), today: todayISO() };
  if (!months.includes(current.month)) months.unshift(current.month);
  if (!years.includes(current.year)) years.unshift(current.year);
  return { months: months.slice(0, 24), years: years.slice(0, 6) };
}

/** 圖表資料 → 給 line-chart 的 dataset 格式 */
export function toChartDatasets(series) {
  return [
    { key: 'income', label: '收入', data: series.income, colorKey: 'income' },
    { key: 'expense', label: '支出', data: series.expense, colorKey: 'expense' },
    { key: 'net', label: '淨額', data: series.net, colorKey: 'net' },
  ];
}

export function keyOf(dateStr, view = 'month') {
  return view === 'year' ? yearKeyOf(dateStr) : monthKeyOf(dateStr);
}

export const defaultCurrency = BASE_CURRENCY;

export default {
  buildDailySeries,
  buildMonthlySeries,
  buildCategorySeries,
  loadMonthDashboard,
  loadYearDashboard,
  loadSummary,
  listAvailablePeriods,
  toChartDatasets,
  keyOf,
};
