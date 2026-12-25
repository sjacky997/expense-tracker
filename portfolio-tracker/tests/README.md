# 測試

- `unit/`：單元測試，涵蓋 money、dates、validation、csv、backup 等純函式。
- `integration/`：整合測試（DB 寫入、匯入匯出、Dashboard 聚合），待對應模組實作後補上。
- `fixtures/`：測試用固定資料，僅供測試，不代表真實持有紀錄。

執行：

```bash
npm test
# 或
node --test "tests/unit/*.test.js"
```
