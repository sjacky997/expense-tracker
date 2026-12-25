import { test } from "node:test";
import assert from "node:assert/strict";
import { buildBackup, parseBackup, SCHEMA_VERSION } from "../../src/core/backup.js";

test("buildBackup 含版本與時間戳", () => {
  const backup = buildBackup({ accounts: [{ id: "acc-1" }] });
  assert.equal(backup.schemaVersion, SCHEMA_VERSION);
  assert.ok(backup.exportedAt);
  assert.deepEqual(backup.accounts, [{ id: "acc-1" }]);
});

test("parseBackup 還原資料", () => {
  const backup = buildBackup({ products: [] });
  const parsed = parseBackup(JSON.stringify(backup));
  assert.equal(parsed.schemaVersion, SCHEMA_VERSION);
  assert.deepEqual(parsed.data.products, []);
});

test("較新版本備份拒絕還原", () => {
  assert.throws(() => parseBackup(JSON.stringify({ schemaVersion: 999 })));
});
