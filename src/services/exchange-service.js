/* =========================================================
 * src/services/exchange-service.js — 匯率與折算
 * ---------------------------------------------------------
 * 匯率來源優先順序（三段回退）：
 *   1. IndexedDB `exchange_rates`（有歷史日期，最正確）
 *   2. localStorage（使用者在設定頁手動輸入的匯率表）
 *   3. app-config / money.js 的預設匯率（示範值）
 *
 * 快取策略：第一次呼叫時載入，`refresh()` 可強制重載。
 * 所有折算都以基準幣 HKD 為中介，避免交叉匯率誤差累積。
 * ========================================================= */

import {
  BASE_CURRENCY,
  DEFAULT_RATES_TO_HKD,
  getRatesToHKD,
  saveRatesToHKD,
  resetRatesToHKD,
} from '../config/app-config.js';
import {
  convertToBaseMinor,
  convertBaseToDisplayMinor,
  convertMinor,
  formatMoney,
  getMinorUnit,
} from '../domain/money.js';
import { normalizeCurrencyCode } from '../domain/normalization.js';
import * as rateRepo from '../db/repositories/exchange-rate-repo.js';
import { warn } from '../utils/logger.js';

let cache = null;
let cacheSource = 'default';

/* ---------- 載入 ---------- */
async function loadFromDB() {
  try {
    if (!(await rateRepo.isAvailable())) return null;
    const rows = await rateRepo.listAll();
    if (!rows.length) return null;

    const latest = new Map();
    for (const row of rows) {
      const code = normalizeCurrencyCode(row.quote_currency);
      if (!code) continue;
      const prev = latest.get(code);
      const curDate = String(row.date || '');
      if (!prev || curDate > String(prev.date || '')) latest.set(code, row);
    }

    const rates = {};
    latest.forEach((row, code) => { rates[code] = Number(row.rate) || 1; });
    return Object.keys(rates).length ? rates : null;
  } catch (err) {
    warn('[exchange-service] 讀取 exchange_rates 失敗，退回 localStorage', err && err.message);
    return null;
  }
}

export async function loadRates(force = false) {
  if (cache && !force) return cache;

  const fromDB = await loadFromDB();
  if (fromDB) {
    cache = { ...DEFAULT_RATES_TO_HKD, ...fromDB, [BASE_CURRENCY]: 1 };
    cacheSource = 'db';
    return cache;
  }

  const fromLS = getRatesToHKD();
  cache = { ...DEFAULT_RATES_TO_HKD, ...(fromLS || {}), [BASE_CURRENCY]: 1 };
  cacheSource = fromLS && Object.keys(fromLS).length ? 'localStorage' : 'default';
  return cache;
}

export function refresh() {
  cache = null;
  cacheSource = 'default';
}

export function getRates() {
  return cache || { ...DEFAULT_RATES_TO_HKD, [BASE_CURRENCY]: 1 };
}

export function getRatesSource() {
  return cacheSource;
}

/* ---------- 單一幣別 ---------- */
export function getRateSync(currency) {
  const code = normalizeCurrencyCode(currency) || BASE_CURRENCY;
  if (code === BASE_CURRENCY) return 1;
  const rate = Number(getRates()[code]);
  return Number.isFinite(rate) && rate > 0 ? rate : 1;
}

/**
 * 非同步取得匯率：先查 DB 該日期（含）之前最新，再退回快取
 * @param {string} currency
 * @param {string} [dateISO]
 */
export async function getRate(currency, dateISO = '') {
  const code = normalizeCurrencyCode(currency) || BASE_CURRENCY;
  if (code === BASE_CURRENCY) return 1;

  try {
    if (await rateRepo.isAvailable()) {
      const row = await rateRepo.getLatest(code, dateISO);
      if (row && Number(row.rate) > 0) return Number(row.rate);
    }
  } catch (err) {
    warn('[exchange-service] 取歷史匯率失敗，改用快取', err && err.message);
  }

  await loadRates();
  return getRateSync(code);
}

/* ---------- 折算 ---------- */
export function toBaseMinor(originalMinor, currency, rate) {
  const code = normalizeCurrencyCode(currency) || BASE_CURRENCY;
  const useRate = Number.isFinite(Number(rate)) && Number(rate) > 0 ? Number(rate) : getRateSync(code);
  return convertToBaseMinor(originalMinor, code, useRate);
}

export function toDisplayMinor(baseMinor, displayCurrency) {
  const code = normalizeCurrencyCode(displayCurrency) || BASE_CURRENCY;
  return convertBaseToDisplayMinor(baseMinor, code, getRates());
}

export function convert(amountMinor, fromCurrency, toCurrency) {
  const from = normalizeCurrencyCode(fromCurrency) || BASE_CURRENCY;
  const to = normalizeCurrencyCode(toCurrency) || BASE_CURRENCY;
  if (from === to) return Math.round(Number(amountMinor) || 0);
  const base = toBaseMinor(amountMinor, from);
  return convertBaseToDisplayMinor(base, to, getRates());
}

export function format(minor, currency = BASE_CURRENCY) {
  return formatMoney(minor, normalizeCurrencyCode(currency) || BASE_CURRENCY);
}

export function minorUnitOf(currency) {
  return getMinorUnit(normalizeCurrencyCode(currency) || BASE_CURRENCY);
}

/* ---------- 寫入（設定頁用） ---------- */
export function saveRates(rates = {}) {
  const clean = { [BASE_CURRENCY]: 1 };
  Object.entries(rates).forEach(([code, rate]) => {
    const c = normalizeCurrencyCode(code);
    const v = Number(rate);
    if (c && Number.isFinite(v) && v > 0) clean[c] = v;
  });
  saveRatesToHKD(clean);
  cache = { ...DEFAULT_RATES_TO_HKD, ...clean };
  cacheSource = 'localStorage';
  return clean;
}

export function resetRates() {
  resetRatesToHKD();
  refresh();
  cache = { ...DEFAULT_RATES_TO_HKD };
  cacheSource = 'default';
  return cache;
}

/** 把目前快取寫回 exchange_rates 倉庫（匯出前保證可重現） */
export async function persistRatesToDB(dateISO = new Date().toISOString().slice(0, 10)) {
  const rates = getRates();
  const rows = Object.keys(rates)
    .filter((code) => code !== BASE_CURRENCY)
    .map((code) => ({
      base_currency: BASE_CURRENCY,
      quote_currency: code,
      rate: rates[code],
      date: dateISO,
      source: 'manual',
    }));
  if (!rows.length) return 0;
  try {
    return await rateRepo.saveMany(rows);
  } catch (err) {
    warn('[exchange-service] 無法寫入 exchange_rates（倉庫未建立），僅保留 localStorage', err && err.message);
    return 0;
  }
}

export default {
  loadRates,
  refresh,
  getRates,
  getRatesSource,
  getRate,
  getRateSync,
  toBaseMinor,
  toDisplayMinor,
  convert,
  format,
  minorUnitOf,
  saveRates,
  resetRates,
  persistRatesToDB,
};
