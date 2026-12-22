import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildDailySeries,
  buildMonthlySeries,
  buildCategorySeries,
  toChartDatasets,
  keyOf,
} from '../../src/services/dashboard-service.js';

function tx(over = {}) {
  return {
    id: over.id || Math.random().toString(36).slice(2),
    date: '2026-12-01',
    month_key: '2026-12',
    year_key: '2026',
    type: 'expense',
    original_currency: 'HKD',
    original_amount_minor: 1000,
    base_currency: 'HKD',
    base_amount_minor: 1000,
    exchange_rate: 1,
    category: '餐飲',
    deleted_at: null,
    ...over,
  };
}

test('buildDailySeries 依日加總，並排除軟刪除', () => {
  const rows = [
    tx({ date: '2026-12-01', original_amount_minor: 1000, base_amount_minor: 1000 }),
    tx({ date: '2026-12-01', original_amount_minor: 2000, base_amount_minor: 2000 }),
    tx({ date: '2026-12-05', type: 'income', original_amount_minor: 30000, base_amount_minor: 30000 }),
    tx({ date: '2026-12-06', original_amount_minor: 999, base_amount_minor: 999, deleted_at: '2026-12-07T00:00:00Z' }),
  ];
  const series = buildDailySeries(rows, { monthKey: '2026-12', displayCurrency: 'HKD' });
  assert.equal(series.labels.length, 31);
  assert.equal(series.expense[0], 3000);
  assert.equal(series.expense[5], 0, '已刪除不計入');
  assert.equal(series.income[4], 30000);
  assert.equal(series.net[0], -3000);
});

test('buildDailySeries 只統計該月資料', () => {
  const rows = [
    tx({ month_key: '2026-12' }),
    tx({ date: '2026-11-30', month_key: '2026-11', year_key: '2026' }),
  ];
  const series = buildDailySeries(rows, { monthKey: '2026-12' });
  assert.equal(series.totals.count !== undefined, true);
  assert.equal(series.expense.reduce((a, b) => a + b, 0), 1000);
});

test('buildMonthlySeries 產生 12 個月', () => {
  const rows = [
    tx({ date: '2026-01-15', month_key: '2026-01', original_amount_minor: 5000, base_amount_minor: 5000 }),
    tx({ date: '2026-12-15', month_key: '2026-12', original_amount_minor: 800, base_amount_minor: 800 }),
    tx({ date: '2025-12-15', month_key: '2025-12', year_key: '2025', original_amount_minor: 700, base_amount_minor: 700 }),
  ];
  const series = buildMonthlySeries(rows, { yearKey: '2026' });
  assert.equal(series.labels.length, 12);
  assert.equal(series.expense[0], 5000);
  assert.equal(series.expense[11], 800);
});

test('buildCategorySeries 依分類彙總並可合併「其他」', () => {
  const rows = [
    tx({ category: '餐飲', base_amount_minor: 3000 }),
    tx({ category: '餐飲', base_amount_minor: 2000 }),
    tx({ category: '交通', base_amount_minor: 1000 }),
    tx({ category: '購物', base_amount_minor: 400 }),
  ];
  const whole = buildCategorySeries(rows, { type: 'expense', topN: 10 });
  assert.equal(whole.labels.length, 3);
  assert.equal(whole.values.reduce((a, b) => a + b, 0), 6400);
  assert.equal(whole.items[0].category, '餐飲');

  const top2 = buildCategorySeries(rows, { type: 'expense', topN: 2 });
  assert.equal(top2.labels.includes('其他'), true);
  assert.equal(top2.values.reduce((a, b) => a + b, 0), 6400);
});

test('toChartDatasets 產生收入 / 支出 / 淨額三條線', () => {
  const series = buildDailySeries([tx({})], { monthKey: '2026-12' });
  const datasets = toChartDatasets(series);
  assert.deepEqual(datasets.map((d) => d.key), ['income', 'expense', 'net']);
  assert.equal(datasets[0].data.length, series.labels.length);
});

test('keyOf 依視圖回傳月鍵 / 年鍵', () => {
  assert.equal(keyOf('2026-12-22', 'month'), '2026-12');
  assert.equal(keyOf('2026-12-22', 'year'), '2026');
});
