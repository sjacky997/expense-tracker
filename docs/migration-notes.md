# 遷移注意事項

## 1. 方案之間的關係

三個方案不是「按一個按鈕升級」，而是**漸進遷移**。能遷移的前提是從第一天就固定：

- 主鍵用 UUID v4，不用自增 ID。
- 金額用整數最小單位 + 幣別，不用浮點。
- 日期用 `YYYY-MM-DD`，並冗餘存 `month_key` / `year_key`。
- 匯率有日期歷史，不只存當前值。
- 商品有 `product_id` 與規格，不是一段自由文字。
- 匯出檔含完整關聯，不只匯出聚合結果。

## 2. 已經走過的路

- 初版 `index.html` 的 `DB_VERSION = 1`，`prices.html` 升到 `2`。
  先開 Dashboard 再開物價頁 → 升級成功；先開物價頁再回 Dashboard → `VersionError`，Dashboard 空白。
  已修正：五個頁面統一 `DB_VERSION = 2`，且每頁的 `onupgradeneeded` 都會補建全部倉庫。
- 交易頁刪除收入後 Dashboard 不顯示，根因同上（版本衝突），不是刪除邏輯壞掉。

### 教訓

- `DB_VERSION` 只能有一份真相。模組化階段由 `src/config/app-config.js` 與 `src/db/schema.js` 提供；
  過渡期請在每個 HTML 的同一位置標註「必須與其他頁面一致」。
- `onupgradeneeded` 要用 `if (!db.objectStoreNames.contains(x))` 建倉庫，做成冪等，
  任何一頁先打開都不會缺表。

## 3. 匯率硬編碼問題

目前各頁面各自有一份 `RATE_TO_HKD`（示範值），`settings.html` 的匯率表存在 `localStorage.exchange_rates`。

遷移步驟：

1. 新增 `src/services/exchange-service.js`：優先讀 `exchange_rates` 倉庫 → 退回 `localStorage` → 退回預設值。
2. 各頁面的 `rateFor(currency)` 改為呼叫 service（同步快取 + 非同步更新）。
3. 刪除各頁面內嵌的 `RATE_TO_HKD`。
4. 匯出時把使用中的匯率寫入 `data.exchange_rates`，保證匯出檔可重現計算結果。

## 4. 從方案一到方案二（本地 → 有後端）

- 資料層只需替換 `src/db/repositories/*`：IndexedDB → HTTP。
- `services/` 與 `ui/` 不動，這是分層的主要目的。
- 需要新增：使用者 ID、同步佇列（離線建立的紀錄）、衝突解決策略（以 `updated_at` 為準，較新者勝）。

## 5. 從方案二到方案三（多使用者 / 雲端）

- 需要真正的 schema migration 工具（而不是只靠 IndexedDB 版本號）。
- 匯出檔可作為「帳號搬遷」與「匯入舊資料」的格式。
- 建議保留 `schema_version` 與 `app_version`，方便排查使用者回報的問題。

## 6. 不要做的事

- 不要用 `localStorage` 存交易資料（5MB 上限、同步阻塞、容易整包壞掉）。
- 不要把聚合結果存回資料庫當原始資料。
- 不要用 `file://` 開啟頁面後測試 Service Worker。
- 不要在 `onupgradeneeded` 裡做非同步操作（交易會自動結束）。
