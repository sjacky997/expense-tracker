import { test } from "node:test";
import assert from "node:assert/strict";
import { isValidDateStr, nextPayDate, formatDate, parseDate } from "../../src/core/dates.js";

test("日期字串驗證", () => {
  assert.equal(isValidDateStr("2022-01-15"), true);
  assert.equal(isValidDateStr("not-a-date"), false);
});

test("年度週期推算下次發放日", () => {
  assert.equal(nextPayDate("2022-05-30", "annual"), "2023-05-30");
});

test("不定期回傳 null", () => {
  assert.equal(nextPayDate("2022-05-30", "irregular"), null);
});

test("formatDate 輸出 yyyy-mm-dd", () => {
  assert.equal(formatDate(parseDate("2022-12-31")), "2022-12-31");
});
