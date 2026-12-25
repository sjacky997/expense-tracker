import { test } from "node:test";
import assert from "node:assert/strict";
import { sortBy, naturalCompare } from "../../src/core/sort.js";

test("數字代號依數值自然排序，英文在後", () => {
  const rows = [
    { code: "2800" },
    { code: "0700" },
    { code: "AAPL" },
    { code: "1211" },
    { code: "0005" },
  ];
  const codes = sortBy(rows, { key: "code" }).map((r) => r.code);
  assert.deepEqual(codes, ["0005", "0700", "1211", "2800", "AAPL"]);
});

test("desc 反向排序", () => {
  const rows = [{ code: "0700" }, { code: "1211" }];
  const codes = sortBy(rows, { key: "code", direction: "desc" }).map((r) => r.code);
  assert.deepEqual(codes, ["1211", "0700"]);
});

test("不改動原陣列", () => {
  const rows = [{ code: "B" }, { code: "A" }];
  sortBy(rows, { key: "code" });
  assert.deepEqual(rows.map((r) => r.code), ["B", "A"]);
});

test("空值排在最後", () => {
  const rows = [{ code: "0700" }, { code: "" }, { code: "1211" }];
  const codes = sortBy(rows, { key: "code" }).map((r) => r.code);
  assert.deepEqual(codes, ["0700", "1211", ""]);
});

test("主要欄位相同時依次要欄位遞增（群組內按代號）", () => {
  const rows = [
    { sector: "Auto", code: "1211" },
    { sector: "Tech", code: "AAPL" },
    { sector: "Auto", code: "0700" },
    { sector: "Tech", code: "9988" },
  ];
  const out = sortBy(rows, { key: "sector", secondaryKey: "code" });
  assert.deepEqual(out.map((r) => `${r.sector}/${r.code}`), [
    "Auto/0700",
    "Auto/1211",
    "Tech/9988",
    "Tech/AAPL",
  ]);
});

test("accessor 取顯示標籤作為比較值", () => {
  const typeLabel = { stock: "股票", etf: "ETF" };
  const rows = [
    { product_type: "stock", code: "1" },
    { product_type: "etf", code: "2" },
  ];
  const out = sortBy(rows, {
    key: "product_type",
    accessor: (r) => typeLabel[r.product_type],
  });
  assert.deepEqual(out.map((r) => r.product_type), ["stock", "etf"]);
});

test("naturalCompare 回傳正負數或零", () => {
  assert.ok(naturalCompare("0700", "1211") < 0);
  assert.ok(naturalCompare("1211", "0700") > 0);
  assert.equal(naturalCompare("AAPL", "AAPL"), 0);
});
