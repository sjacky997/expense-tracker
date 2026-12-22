import test from 'node:test';
import assert from 'node:assert/strict';

import {
  toMinor,
  fromMinor,
  parseAmountToMinor,
  convertToBaseMinor,
  formatMoney,
  sumMinor,
  getMinorUnit,
} from '../../src/domain/money.js';

test('toMinor 以整數最小單位儲存（兩位小數幣別 ×100）', () => {
  assert.equal(toMinor(12.34, 'HKD'), 1234);
  assert.equal(toMinor('12.34', 'HKD'), 1234);
  assert.equal(toMinor(0.005, 'HKD'), 1);
  assert.equal(toMinor(-5.5, 'HKD'), -550);
  assert.equal(toMinor(null, 'HKD'), 0);
});

test('JPY / KRW 沒有小數，小數位為 0', () => {
  assert.equal(getMinorUnit('JPY'), 0);
  assert.equal(getMinorUnit('KRW'), 0);
  assert.equal(getMinorUnit('HKD'), 2);
  assert.equal(toMinor(1200, 'JPY'), 1200);
  assert.equal(fromMinor(1200, 'JPY'), 1200);
});

test('fromMinor 還原成人類可讀金額', () => {
  assert.equal(fromMinor(1234, 'HKD'), 12.34);
  assert.equal(fromMinor(0, 'HKD'), 0);
  assert.equal(fromMinor(1, 'HKD'), 0.01);
});

test('parseAmountToMinor 解析字串輸入並四捨五入', () => {
  assert.equal(parseAmountToMinor('12.34', 'HKD'), 1234);
  assert.equal(parseAmountToMinor('1,234.5', 'HKD'), 123450);
  assert.equal(parseAmountToMinor('', 'HKD'), null);
  // 無法解析時回 null，方便上層顯示「格式錯誤」而不是默默變 0
  assert.equal(parseAmountToMinor('abc', 'HKD'), null);
  assert.equal(parseAmountToMinor('12.34', 'JPY'), 12);
});

test('convertToBaseMinor 按匯率折算（簽名：金額, 原幣, 匯率）', () => {
  // 100 CNY，匯率 1.08 → 108 HKD → 10800 分
  assert.equal(convertToBaseMinor(10000, 'CNY', 1.08), 10800);
  assert.equal(convertToBaseMinor(10000, 'HKD', 1), 10000);
  // 10000 JPY，匯率 0.052 → 520 HKD → 52000 分（JPY 無小數）
  assert.equal(convertToBaseMinor(10000, 'JPY', 0.052), 52000);
  // 匯率無效時回退 1:1，不炸掉
  assert.equal(convertToBaseMinor(10000, 'HKD', 0), 10000);
});

test('formatMoney 依幣別格式輸出', () => {
  assert.match(formatMoney(1234, 'HKD'), /12\.34/);
  assert.match(formatMoney(1234, 'HKD'), /HK\$|HKD|\$/);
  assert.equal(formatMoney(1200, 'JPY').includes('.00'), false);
  assert.match(formatMoney(0, 'HKD'), /0\.00/);
});

test('sumMinor 加總並忽略非數字', () => {
  assert.equal(sumMinor([100, 200, 300]), 600);
  assert.equal(sumMinor([]), 0);
  assert.equal(sumMinor([100, null, '200']), 300);
});
