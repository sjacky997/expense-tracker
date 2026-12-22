import test from 'node:test';
import assert from 'node:assert/strict';

import {
  normalizeCurrencyCode,
  normalizeCountryCode,
  normalizeProductName,
  productExactKey,
  parseSpec,
  computeUnitPrice,
  groupPriceObservations,
} from '../../src/domain/normalization.js';

test('normalizeCurrencyCode 去空白轉大寫', () => {
  assert.equal(normalizeCurrencyCode('hkd'), 'HKD');
  assert.equal(normalizeCurrencyCode(' usd '), 'USD');
  assert.equal(normalizeCurrencyCode(''), '');
  assert.equal(normalizeCurrencyCode(null), '');
});

test('normalizeCountryCode 去空白轉大寫', () => {
  assert.equal(normalizeCountryCode('hk'), 'HK');
  assert.equal(normalizeCountryCode(' jp '), 'JP');
  assert.equal(normalizeCountryCode(''), '');
});

test('normalizeProductName 去多餘空白、全形轉半形', () => {
  assert.equal(normalizeProductName('  可口可樂  '), '可口可樂');
  assert.equal(normalizeProductName('Coke   Zero'), 'Coke Zero');
  assert.equal(normalizeProductName('ＡＢＣ'), 'ABC');
});

test('productExactKey 以 名稱+規格+單位 去重', () => {
  const a = productExactKey({ name: '牛奶', spec: '1L', unit: '盒' });
  const b = productExactKey({ name: ' 牛奶 ', spec: '1L', unit: '盒' });
  const c = productExactKey({ name: '牛奶', spec: '2L', unit: '盒' });
  assert.equal(a, b);
  assert.notEqual(a, c);
});

test('parseSpec 解析「數量 × 單包規格」', () => {
  const simple = parseSpec('1', '件');
  assert.equal(simple.canComputeUnitPrice, true);
  assert.equal(simple.totalBaseQuantity, 1);

  const pack = parseSpec('3x500ml', '支');
  assert.equal(pack.canComputeUnitPrice, true);
  assert.equal(pack.totalBaseQuantity, 1500);
  assert.equal(pack.displayUnit, '100ml');
});

test('computeUnitPrice 用總價除以總量', () => {
  // 30 HKD 買 3 x 500ml = 1500ml → 每 100ml 2 HKD
  const spec = parseSpec('3x500ml', '支');
  const unit = computeUnitPrice(3000, spec, { baseCurrency: 'HKD' });
  assert.equal(unit.pricePerDisplayMinorRounded, 200);
  assert.match(unit.formatted, /2\.00/);
});

test('groupPriceObservations 依店舖分組並取最新價', () => {
  const rows = [
    { product_name: '可樂', product_spec: '330ml', product_unit: '罐', store_name: 'A 店', base_amount_minor: 500, original_amount_minor: 500, original_currency: 'HKD', date: '2026-01-01' },
    { product_name: '可樂', product_spec: '330ml', product_unit: '罐', store_name: 'A 店', base_amount_minor: 450, original_amount_minor: 450, original_currency: 'HKD', date: '2026-02-01' },
    { product_name: '可樂', product_spec: '330ml', product_unit: '罐', store_name: 'B 店', base_amount_minor: 600, original_amount_minor: 600, original_currency: 'HKD', date: '2026-02-01' },
  ];
  const key = productExactKey({ name: '可樂', spec: '330ml', unit: '罐' });
  const groups = groupPriceObservations(rows, { dimension: 'store', productKey: key });
  assert.equal(groups.length, 2);
  // 每組取該店「最新日期」的價格，count 為該日期同價樣本數
  assert.equal(groups[0].baseMinor, 450, 'A 店取 2026-02-01 的 450');
  assert.equal(groups[0].date, '2026-02-01');
  assert.equal(groups[1].baseMinor, 600);
  assert.equal(groups[0].count >= 1, true);
});
