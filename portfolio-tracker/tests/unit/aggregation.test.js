import { test } from "node:test";
import assert from "node:assert/strict";
import { holdingsFromTransactions, dividendsByCurrency, count } from "../../src/modules/dashboard/dashboard.aggregation.js";

test("推算淨持倉與買入成本", () => {
  const txns = [
    { product_id: "p1", type: "buy", quantity: 100, price_minor: 38000 },
    { product_id: "p1", type: "sell", quantity: 30, price_minor: 40000 },
  ];
  const holdings = holdingsFromTransactions(txns);
  assert.equal(holdings.length, 1);
  assert.equal(holdings[0].quantity, 70);
  assert.equal(holdings[0].cost_minor, 38000 * 100);
});

test("股息依幣種分組", () => {
  const divs = [
    { currency: "HKD", total_amount_minor: 40000, tax_minor: 0 },
    { currency: "HKD", total_amount_minor: 20000, tax_minor: 2000 },
    { currency: "USD", total_amount_minor: 5000, tax_minor: 0 },
  ];
  const out = dividendsByCurrency(divs);
  assert.equal(out.HKD.count, 2);
  assert.equal(out.HKD.total_minor, 60000);
  assert.equal(out.HKD.tax_minor, 2000);
  assert.equal(out.USD.count, 1);
});

test("count 處理空值", () => {
  assert.equal(count(undefined), 0);
  assert.equal(count([1, 2]), 2);
});
