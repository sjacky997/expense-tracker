import { test } from "node:test";
import assert from "node:assert/strict";
import { accountLabel } from "../../src/modules/shared/options.js";

test("同名券商多帳戶標籤帶出幣種與類型", () => {
  const a = {
    broker_name: "富途牛牛（Futu）",
    currency: "HKD",
    account_type: "保證金帳戶（融資）",
  };
  assert.equal(accountLabel(a), "富途牛牛（Futu） · HKD · 保證金帳戶（融資）");
});

test("缺類型時只顯示名稱與幣種", () => {
  assert.equal(accountLabel({ broker_name: "IBKR", currency: "USD" }), "IBKR · USD");
});
