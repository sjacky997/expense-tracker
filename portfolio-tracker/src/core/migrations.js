// 資料庫版本升級與舊資料遷移。
// 目前為 v1，尚無遷移邏輯；後續版本於此依舊版本逐步升級。

export function runMigrations(db, oldVersion, newVersion) {
  // 範例：
  // if (oldVersion < 2) { /* 遷移至 v2 */ }
  // if (oldVersion < 3) { /* 遷移至 v3 */ }
  return db;
}
