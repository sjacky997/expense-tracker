# JSON 匯出格式（遷移契約）

這份格式是「方案一（純前端）→ 方案二 / 方案三（有後端）」的唯一契約。
只要匯出檔保住所有原始紀錄與關聯 ID，換資料庫或換後端時都不需要重新輸入資料。

## 外層結構

```json
{
  "schema_version": 1,
  "exported_at": "2026-12-22T10:00:00Z",
  "app_version": "0.1.0",
  "base_currency": "HKD",
  "data": {
    "settings": [],
    "countries": [],
    "stores": [],
    "products": [],
    "exchange_rates": [],
    "transactions": [],
    "price_observations": []
  }
}
```

| 欄位 | 說明 |
|---|---|
| `schema_version` | 整數，目前為 `1`。載入時必須先比較，大於支援版本要拒絕 |
| `exported_at` | ISO 8601 UTC |
| `app_version` | 產生此檔的應用版本 |
| `base_currency` | 匯出時所有 `base_*` 金額所用的基準幣，固定 `HKD` |
| `data.*` | 七個集合，與 IndexedDB 倉庫一一對應 |

## 檔案命名

`expense-tracker-YYYYMMDD-HHmm.json`（由 `settings.html` 的「匯出完整 JSON」產生）。

## 匯入規則

1. 先以 `JSON.parse` 解析，去掉可能的 BOM。
2. 驗證：`schema_version` 存在且 ≤ 目前支援版本；`data` 為物件。
3. 以 `id` 為主鍵 `put`：同 id 覆蓋、其他既有紀錄保留（合併而非整檔替換）。
4. `settings` 中若帶 `display_currency`，一併還原到 `localStorage`。
5. 匯入前必須讓使用者確認集合筆數；匯入後重新整理筆數統計。

## 版本升級規則

- 只增加欄位、不改變語意 → `schema_version` 不變，讀取端給預設值。
- 改變欄位語意、拆併表、改主鍵 → `schema_version + 1`，並新增 `src/db/migrations/v{n}-to-v{n+1}.js`。
- 舊檔匯入時，依 `schema_version` 依序套用遷移函式，再寫入。

## 匯出 CSV（僅供 Excel 檢視，不是契約）

`transactions-YYYYMMDD-HHmm.csv`，UTF-8 with BOM，欄位順序：

```text
status,date,type,category,subcategory,channel,platform,store_name,product_name,
original_currency,original_amount,exchange_rate,exchange_rate_source,
base_currency,base_amount,note,plan_title,plan_id,period_no,
rating,rating_note,rated_at,source,external_id,import_batch_id,deleted_at
```

`status` 為 `有效` 或 `已刪除`（= `deleted_at` 有值），放第一欄方便在 Excel 直接篩出畫面上看到的清單。
預設匯出含已刪除資料（完整備份），所以列數會多於畫面；要一致請把「已刪除資料」改「不包含」。

`original_amount` / `base_amount` 是主單位小數（`10000` → `100.00`），為可讀性而輸出；
內部與 JSON 備份仍是 `original_amount_minor` / `base_amount_minor` 整數最小單位。

CSV 只是給人看的快照，**不保證能還原關聯**（例如 `product_id`）。要備份請用 JSON。
