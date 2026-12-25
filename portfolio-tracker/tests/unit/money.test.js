import { test } from "node:test";
import assert from "node:assert/strict";
import { toMinor, toMajor, formatMinor, decimalsFor } from "../../src/core/money.js";

test("HKD 主單位與最小單位雙向轉換", () => {
  assert.equal(toMinor(1234.5, "HKD"), 123450);
  assert.equal(toMajor(123450, "HKD"), 1234.5);
});

test("JPY 無小數位", () => {
  assert.equal(decimalsFor("JPY"), 0);
  assert.equal(toMinor(100, "JPY"), 100);
  assert.equal(toMajor(100, "JPY"), 100);
});

test("SGD 兩位小數", () => {
  assert.equal(decimalsFor("SGD"), 2);
  assert.equal(toMinor(12.34, "SGD"), 1234);
  assert.equal(toMajor(1234, "SGD"), 12.34);
});

test("formatMinor 加上幣別符號", () => {
  assert.match(formatMinor(123450, "HKD"), /HK\$1,234\.50/);
});
