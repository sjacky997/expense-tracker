import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCSV, toCSV, rowsToObjects } from "../../src/core/csv.js";

test("解析一般 CSV", () => {
  const rows = parseCSV("a,b,c\n1,2,3");
  assert.deepEqual(rows, [["a", "b", "c"], ["1", "2", "3"]]);
});

test("解析含引號與逗號的欄位", () => {
  const rows = parseCSV('name,note\n"ACME, Ltd","hello, world"');
  assert.deepEqual(rows[1], ["ACME, Ltd", "hello, world"]);
});

test("toCSV 與物件列轉換", () => {
  const csv = toCSV([["a", "b"], ["1", "x,y"]]);
  const rows = parseCSV(csv);
  const objs = rowsToObjects(["a", "b"], rows.slice(1));
  assert.deepEqual(objs[0], { a: "1", b: "x,y" });
});
