/* =========================================================
 * src/services/import-export-service.js — 匯出與匯入
 * ---------------------------------------------------------
 * 匯出檔是方案的遷移契約（schema_version = 1）：
 *   { schema_version, exported_at, app_version, base_currency, data }
 * data 內含 settings / countries / stores / products /
 *   exchange_rates / transactions / price_observations
 *
 * 匯入策略：
 *   merge   以 id 為鍵覆蓋（預設，最安全）
 *   replace 先清空再寫入（等同還原）
 * ========================================================= */

import * as txRepo from '../db/repositories/transaction-repo.js';
import * as priceRepo from '../db/repositories/price-repo.js';
import * as productRepo from '../db/repositories/product-repo.js';
import * as storeRepo from '../db/repositories/store-repo.js';
import * as countryRepo from '../db/repositories/country-repo.js';
import * as rateRepo from '../db/repositories/exchange-rate-repo.js';
import * as settingsRepo from '../db/repositories/settings-repo.js';
import {
  createExportEnvelope,
  parseExportEnvelope,
  downloadJson,
  buildBackupFilename,
} from '../utils/json.js';
import { transactionsToCsv, priceObservationsToCsv, downloadCsv } from '../utils/csv.js';
import { APP_VERSION, BASE_CURRENCY, getDisplayCurrency } from '../config/app-config.js';
import { IMPORT_MODE } from '../config/constants.js';
import { getRates } from './exchange-service.js';
import { warn } from '../utils/logger.js';

/* ---------- 匯出 ---------- */
export async function collectData() {
  const [transactions, priceObservations, products, stores, countries] = await Promise.all([
    txRepo.listAll(),
    priceRepo.listAll(),
    productRepo.listAll(),
    storeRepo.listAll(),
    countryRepo.listAll(),
  ]);

  let exchangeRates = [];
  try {
    exchangeRates = await rateRepo.listAll();
  } catch (err) {
    warn('[import-export] 讀取 exchange_rates 失敗，改用目前匯率快照', err && err.message);
  }
  if (!exchangeRates.length) {
    const rates = getRates();
    exchangeRates = Object.keys(rates)
      .filter((code) => code !== BASE_CURRENCY)
      .map((code) => ({
        base_currency: BASE_CURRENCY,
        quote_currency: code,
        rate: rates[code],
        date: null,
        source: 'snapshot',
      }));
  }

  const settings = [
    { key: 'base_currency', value: BASE_CURRENCY },
    { key: 'display_currency', value: getDisplayCurrency() },
  ];

  return {
    settings,
    countries,
    stores,
    products,
    exchange_rates: exchangeRates,
    transactions,
    price_observations: priceObservations,
  };
}

export async function buildEnvelope() {
  const data = await collectData();
  return createExportEnvelope(data, {
    app_version: APP_VERSION,
    base_currency: BASE_CURRENCY,
  });
}

/** 匯出 JSON 檔（瀏覽器會觸發下載） */
export async function exportJson(filename) {
  const envelope = await buildEnvelope();
  const name = filename || buildBackupFilename('expense-tracker', new Date(), 'export');
  if (typeof document !== 'undefined') downloadJson(name, envelope);
  return { filename: name, envelope };
}

export async function exportTransactionsCsv(filename) {
  const rows = await txRepo.listActive();
  const csv = transactionsToCsv(rows);
  const name = filename || `transactions-${new Date().toISOString().slice(0, 10)}.csv`;
  if (typeof document !== 'undefined') downloadCsv(name, csv);
  return { filename: name, csv, count: rows.length };
}

export async function exportPricesCsv(filename) {
  const rows = await priceRepo.listActive();
  const csv = priceObservationsToCsv(rows);
  const name = filename || `prices-${new Date().toISOString().slice(0, 10)}.csv`;
  if (typeof document !== 'undefined') downloadCsv(name, csv);
  return { filename: name, csv, count: rows.length };
}

/* ---------- 匯入 ---------- */
function summarizeCounts(data = {}) {
  return {
    transactions: (data.transactions || []).length,
    price_observations: (data.price_observations || []).length,
    products: (data.products || []).length,
    stores: (data.stores || []).length,
    countries: (data.countries || []).length,
    exchange_rates: (data.exchange_rates || []).length,
    settings: (data.settings || []).length,
  };
}

/** 只解析與驗證，不寫入（給「匯入前確認」對話框用） */
export function inspectImport(input) {
  const parsed = parseExportEnvelope(input);
  if (!parsed.ok) {
    return {
      ok: false,
      errors: parsed.errors,
      warnings: parsed.warnings,
      counts: null,
      envelope: null,
    };
  }
  return {
    ok: true,
    errors: [],
    warnings: parsed.warnings,
    counts: summarizeCounts(parsed.envelope.data),
    envelope: parsed.envelope,
  };
}

async function mergeRows(rows = [], save) {
  let skipped = 0;
  for (const row of rows) {
    try {
      await save(row);
    } catch (err) {
      skipped += 1;
      warn('[import-export] 略過一筆無法匯入的紀錄', err && err.message);
    }
  }
  return skipped;
}

export async function importData(input, options = {}) {
  const { mode = IMPORT_MODE.MERGE, onProgress } = options;
  const inspected = inspectImport(input);
  if (!inspected.ok) {
    throw new Error(inspected.errors.map((e) => e.message).join('；') || '匯入檔格式錯誤');
  }

  const { data } = inspected.envelope;
  const report = { mode, counts: inspected.counts, warnings: inspected.warnings };

  if (mode === IMPORT_MODE.REPLACE) {
    await txRepo.replaceAll(data.transactions || []);
    await priceRepo.replaceAll(data.price_observations || []);
    if (onProgress) onProgress('replace:done');
  } else {
    // 合併模式：逐筆容錯，壞掉的一筆不該讓整包匯入失敗
    const skipped = await mergeRows((data.transactions || []), (row) => txRepo.create(row));
    report.skippedTransactions = skipped;
    report.skippedPrices = await mergeRows((data.price_observations || []), (row) => priceRepo.create(row));
    if (onProgress) onProgress('merge:done');
  }

  await productRepo.replaceAll(data.products || []);
  await storeRepo.replaceAll(data.stores || []);

  try {
    if ((data.countries || []).length) await countryRepo.bulkUpsert(data.countries);
  } catch (err) {
    warn('[import-export] countries 倉庫不存在，略過國家清單', err && err.message);
  }

  try {
    if ((data.exchange_rates || []).length) await rateRepo.saveMany(data.exchange_rates);
  } catch (err) {
    warn('[import-export] exchange_rates 倉庫不存在，略過匯率歷史', err && err.message);
  }

  if ((data.settings || []).length) {
    const entries = {};
    data.settings.forEach((s) => { if (s && s.key) entries[s.key] = s.value; });
    try {
      await settingsRepo.setManySettings(entries);
    } catch (err) {
      warn('[import-export] 寫入 settings 失敗，改用 localStorage', err && err.message);
    }
    if (entries.display_currency && typeof localStorage !== 'undefined') {
      localStorage.setItem('display_currency', String(entries.display_currency));
    }
  }

  if (onProgress) onProgress('done');
  return report;
}

export async function clearAllData() {
  await txRepo.replaceAll([]);
  await priceRepo.replaceAll([]);
  await productRepo.replaceAll([]);
  await storeRepo.replaceAll([]);
}

export default {
  collectData,
  buildEnvelope,
  exportJson,
  exportTransactionsCsv,
  exportPricesCsv,
  inspectImport,
  importData,
  clearAllData,
};
