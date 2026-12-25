import { test } from "node:test";
import assert from "node:assert/strict";
import { validate } from "../../src/core/validation.js";

const RULES = {
  broker_name: { required: true, type: "string" },
  currency: { required: true, enum: ["HKD", "USD"] },
  trade_date: { type: "date" },
};

test("有效記錄通過驗證", () => {
  const { valid, errors } = validate({ broker_name: "ABC", currency: "HKD" }, RULES);
  assert.equal(valid, true);
  assert.deepEqual(errors, {});
});

test("缺必填欄位失敗", () => {
  const { valid, errors } = validate({ currency: "HKD" }, RULES);
  assert.equal(valid, false);
  assert.ok(errors.broker_name);
});

test("列舉值與日期驗證", () => {
  const bad = validate({ broker_name: "X", currency: "EUR", trade_date: "bad" }, RULES);
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.currency);
  assert.ok(bad.errors.trade_date);
});
