# 資料模型

資料庫：`expense_tracker_db`，目前版本 `2`（`DB_VERSION`）。
所有頁面必須使用同一個版本號，否則會拋 `VersionError`。

## 物件倉庫（Object Store）

| 倉庫 | 主鍵 | 索引 | 說明 |
|---|---|---|---|
| `transactions` | `id` | `date`, `month_key`, `year_key`, `type`, `base_currency`, `platform`, `original_currency`, `category` | 收支紀錄 |
| `price_observations` | `id` | `date`, `month_key`, `year_key`, `product_id`, `store_id`, `country_code`, `original_currency` | 物價觀察 |
| `products` | `id` | `name` | 標準化商品 |
| `stores` | `id` | `name` | 店鋪 |
| `countries` | `code` | — | 國家 / 地區（目前多用常數表） |
| `exchange_rates` | `id` | `base_currency`, `quote_currency`, `date` | 歷史匯率（模組化階段使用） |
| `settings` | `key` | — | 偏好設定（模組化階段使用） |

## transactions 欄位

| 欄位 | 型別 | 說明 |
|---|---|---|
| `id` | string | UUID v4 |
| `date` | string | `YYYY-MM-DD` |
| `month_key` | string | `YYYY-MM`，由 `date` 推導 |
| `year_key` | string | `YYYY`，由 `date` 推導 |
| `type` | string | `expense` / `income` |
| `category` | string | 主分類 |
| `subcategory` | string | 子分類，可空 |
| `channel` | string | `offline` / `online` |
| `platform` | string | `offline`、`taobao`、`jd`、`amazon`、`shopee`、`other_online` … |
| `store_name` | string | 店名 / 賣家 |
| `product_name` | string | 商品名，可空 |
| `original_currency` | string | ISO 4217 |
| `original_amount_minor` | int | 原幣最小單位（JPY/KRW 為 1，其餘為分） |
| `exchange_rate` | number | 1 單位原幣 = 多少 HKD |
| `exchange_rate_date` | string | 匯率取用日期 |
| `shipping_minor` | int | 運費（原幣最小單位），可空 |
| `base_currency` | string | 固定 `HKD` |
| `base_amount_minor` | int | HKD 分 |
| `note` | string | 備註 |
| `created_at` / `updated_at` | string | ISO 時間戳 |
| `deleted_at` | string \| null | 軟刪除 |

### 支出分類（兩級）

| 主分類 | 子分類 |
|---|---|
| 餐飲 | 三餐、外賣、零食、飲料、買菜 |
| 居住 | 房租 / 房貸、水電燃氣、物業、網絡 |
| 交通 | 公交地鐵、打車、油費、停車、維修 |
| 購物 | 日用品、服飾、數碼、家居 |
| 休閒娛樂 | 電影、遊戲、旅行、聚會、訂閱服務 |
| 其他 | 醫療、教育、人情、保險、手續費 |

### 收入分類

薪資（月薪 / 獎金）、投資（股息 / 利息）、其他收入。

## price_observations 欄位

| 欄位 | 型別 | 說明 |
|---|---|---|
| `id` | string | UUID v4 |
| `date` | string | `YYYY-MM-DD` |
| `month_key` / `year_key` | string | 聚合用 |
| `product_id` | string | 關聯 `products.id` |
| `product_name` | string | 冗餘欄位，方便列表顯示 |
| `product_spec` | string | 規格，如 `500ml`、`12x330ml` |
| `product_unit` | string | 計價單位，如 `瓶`、`kg` |
| `store_id` | string | 關聯 `stores.id` |
| `store_name` | string | 冗餘欄位 |
| `country_code` | string | `HK` / `CN` / `JP` … |
| `original_currency` | string | ISO 4217 |
| `original_price_minor` | int | 原幣最小單位 |
| `base_price_minor` | int | HKD 分 |
| `unit_price_minor` | int | 每單位價格（可比價），可空 |
| `note` | string | 備註 |
| `created_at` / `updated_at` / `deleted_at` | string | 同上 |

## 金額約定

- 一律整數最小單位：`HKD` / `CNY` / `USD` / `TWD` / `THB` … → ×100；`JPY` / `KRW` → ×1。
- 折算鏈：原幣 → `exchange_rate` → HKD（`base_*`）→ 顯示幣（只影響畫面）。
- 顯示幣只存在 `localStorage.display_currency`，不回寫任何紀錄。

## 索引使用情況

- `month_key` / `year_key`：Dashboard 月、年聚合。
- `category`：交易列表篩選與未來的支出分類圖。
- `product_id` + `store_id` + `country_code`：價格比較的 group by 維度。
