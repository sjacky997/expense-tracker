import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCSV, CSV_SPECS } from "../../src/modules/import-export/csv-export.js";

const BOM = "\uFEFF";
const stripBom = (csv) => csv.replace(/^\uFEFF/, "");

test("交易 CSV 金額換算主單位並保留標頭", () => {
  const records = [
    {
      id: "txn-1", account_id: "acc-1", product_id: "prd-1", type: "buy",
      trade_date: "2022-01-15", price_minor: 38000, quantity: 100,
      fee_minor: 1500, tax_minor: 0, currency: "HKD", note: "測試",
    },
  ];
  const csv = buildCSV("transactions", records);
  assert.ok(csv.startsWith(BOM));
  const lines = stripBom(csv).split("\n");
  assert.equal(lines[0], CSV_SPECS.transactions.headers.join(","));
  assert.ok(lines[1].includes("380.00"));
  assert.ok(lines[1].includes("15.00"));
  assert.ok(lines[1].includes("0.00"));
});

test("JPY 金額不帶小數", () => {
  const records = [
    {
      id: "txn-2", account_id: "acc-1", product_id: "prd-1", type: "buy",
      trade_date: "2022-02-01", price_minor: 1000, quantity: 1,
      fee_minor: 0, tax_minor: 0, currency: "JPY",
    },
  ];
  const csv = stripBom(buildCSV("transactions", records));
  assert.ok(csv.includes("1000"));
  assert.ok(!csv.includes("1000.00"));
});

test("空資料仍只輸出標頭列", () => {
  const csv = stripBom(buildCSV("accounts", []));
  assert.equal(csv.split("\n").length, 1);
  assert.ok(csv.startsWith(CSV_SPECS.accounts.headers.join(",")));
});

test("未知 store 拋錯", () => {
  assert.throws(() => buildCSV("nope", []));
});
