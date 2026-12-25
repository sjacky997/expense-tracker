import { test } from "node:test";
import assert from "node:assert/strict";
import { STORES, RECORD_STORES } from "../../src/core/schema.js";

test("RECORD_STORES 涵蓋所有業務明細 store", () => {
  for (const s of STORES) {
    if (s.name !== "settings") {
      assert.ok(RECORD_STORES.includes(s.name), `缺少 ${s.name}`);
    }
  }
});

test("清除紀錄時保留 settings 偏好設定", () => {
  assert.ok(!RECORD_STORES.includes("settings"));
});
