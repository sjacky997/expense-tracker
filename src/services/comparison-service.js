/* =========================================================
 * src/services/comparison-service.js — 價格比較
 * ---------------------------------------------------------
 * 三個維度：
 *   store   同商品，各店最新價 → 基準是最低價
 *   country 同商品，各國最新價 → 基準是最低價
 *   period  同商品，各年平均價 → 基準是最早年份
 * 分組與平均都委派 normalization.groupPriceObservations，
 * 這裡只負責「取資料 → 算差距 → 排序 → 給圖表用」。
 * ========================================================= */

import * as priceRepo from '../db/repositories/price-repo.js';
import {
  groupPriceObservations,
  listComparableProducts,
  computePriceDiff,
  productExactKey,
  formatUnitPrice,
} from '../domain/normalization.js';
import { formatMoney } from '../domain/money.js';
import { COMPARE_DIMENSION, COMPARE_BASELINE } from '../config/constants.js';
import { BASE_CURRENCY } from '../config/app-config.js';

/* ---------- 商品清單 ---------- */
export async function listProductsForComparison(options = {}) {
  const rows = options.rows || (await priceRepo.listActive());
  return listComparableProducts(rows, options);
}

/* ---------- 核心比較 ---------- */
export function compareRows(observations = [], options = {}) {
  const {
    dimension = COMPARE_DIMENSION.STORE,
    productKey = '',
    keyMode = 'exact',
    useUnitPrice = false,
    mergeSpecs = false,
  } = options;

  const groups = groupPriceObservations(observations, {
    dimension,
    productKey: productKey || null,
    keyMode,
    useUnitPrice,
    mergeSpecs,
  });

  if (!groups.length) {
    return {
      dimension,
      productKey,
      useUnitPrice,
      currency: BASE_CURRENCY,
      baselineKey: '',
      baselineMinor: 0,
      rows: [],
      maxMinor: 0,
      minMinor: 0,
    };
  }

  // 基準：店 / 國 → 最低價；時期 → 最早年份
  let baseline;
  if (dimension === COMPARE_DIMENSION.PERIOD) {
    baseline = groups.slice().sort((a, b) => String(a.key).localeCompare(String(b.key)))[0];
  } else {
    baseline = groups.slice().sort((a, b) => a.baseMinor - b.baseMinor)[0];
  }

  const rows = groups.map((group) => {
    const diff = computePriceDiff(group.baseMinor, baseline.baseMinor);
    return {
      ...group,
      formattedBase: group.isUnitPrice && group.unitLabel
        ? formatUnitPrice({ pricePerDisplayMinor: group.baseMinor, displayUnit: group.unitLabel })
        : formatMoney(group.baseMinor, BASE_CURRENCY),
      formattedOriginal: formatMoney(group.originalAmountMinor, group.currency || BASE_CURRENCY),
      diffMinor: diff.diffMinor ?? (group.baseMinor - baseline.baseMinor),
      diffPercent: diff.diffPercent ?? 0,
      diffLabel: diff.label || '',
      isBaseline: group.key === baseline.key,
    };
  });

  const values = rows.map((r) => r.baseMinor);
  return {
    dimension,
    productKey,
    useUnitPrice,
    currency: BASE_CURRENCY,
    baselineKey: baseline.key,
    baselineLabel: baseline.label,
    baselineMinor: baseline.baseMinor,
    rows,
    minMinor: Math.min(...values),
    maxMinor: Math.max(...values),
  };
}

/* ---------- 三個維度的便捷入口 ---------- */
export async function compareByStore(productKey, options = {}) {
  const rows = options.rows || (await priceRepo.listActive());
  return compareRows(rows, { ...options, dimension: COMPARE_DIMENSION.STORE, productKey });
}

export async function compareByCountry(productKey, options = {}) {
  const rows = options.rows || (await priceRepo.listActive());
  return compareRows(rows, { ...options, dimension: COMPARE_DIMENSION.COUNTRY, productKey });
}

export async function compareByPeriod(productKey, options = {}) {
  const rows = options.rows || (await priceRepo.listActive());
  return compareRows(rows, { ...options, dimension: COMPARE_DIMENSION.PERIOD, productKey });
}

export async function compareByDimension(dimension, productKey, options = {}) {
  if (dimension === COMPARE_DIMENSION.COUNTRY) return compareByCountry(productKey, options);
  if (dimension === COMPARE_DIMENSION.PERIOD) return compareByPeriod(productKey, options);
  return compareByStore(productKey, options);
}

/* ---------- 給圖表 / 表格 ---------- */
export function toBarChartData(result) {
  return {
    labels: result.rows.map((r) => r.label),
    values: result.rows.map((r) => r.baseMinor),
    currency: result.currency,
    baselineKey: result.baselineKey,
  };
}

export function summarizeResult(result) {
  if (!result || !result.rows.length) {
    return { count: 0, spreadMinor: 0, spreadPercent: 0, cheapestLabel: '', highestLabel: '' };
  }
  const sorted = result.rows.slice().sort((a, b) => a.baseMinor - b.baseMinor);
  const cheapest = sorted[0];
  const highest = sorted[sorted.length - 1];
  const spreadMinor = highest.baseMinor - cheapest.baseMinor;
  return {
    count: result.rows.length,
    spreadMinor,
    spreadPercent: cheapest.baseMinor > 0 ? (spreadMinor / cheapest.baseMinor) * 100 : 0,
    cheapestLabel: cheapest.label,
    highestLabel: highest.label,
    formattedSpread: formatMoney(spreadMinor, result.currency || BASE_CURRENCY),
  };
}

export const baselineOf = COMPARE_BASELINE;
export const productKeyOf = productExactKey;

export default {
  listProductsForComparison,
  compareRows,
  compareByStore,
  compareByCountry,
  compareByPeriod,
  compareByDimension,
  toBarChartData,
  summarizeResult,
};
