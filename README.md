# expense-tracker（記帳本）

本地優先的個人記帳 + 物價比較工具。純前端、無後端、資料存在瀏覽器 IndexedDB，
完整資料可一鍵匯出成 JSON，方便日後遷移到有後端的方案二 / 方案三。

- 基準幣：**HKD**（金額一律以整數最小單位 `amount_minor` 儲存，避免浮點誤差）
- 前端：原生 HTML / CSS / JavaScript（ES Module 結構預留）+ Chart.js 4（CDN）
- 儲存：IndexedDB `expense_tracker_db`（目前版本 **v2**）

## 目前狀態

五個頁面皆為「自包含」版本（CSS 與邏輯內嵌在各自的 HTML），可直接在瀏覽器開啟使用；
`src/` 下是模組化重構的骨架，已完成的模組見下表。

| 頁面 | 功能 | 狀態 |
|---|---|---|
| `index.html` | Dashboard：月 / 年收支曲線、顯示幣切換、示例資料 | ✅ 可用 |
| `transactions.html` | 交易錄入（線下 / 網購、多幣、兩級支出分類）、篩選、軟刪除 | ✅ 可用 |
| `prices.html` | 物價觀察錄入（商品 / 規格 / 店 / 國家） | ✅ 可用 |
| `compare.html` | 價格比較：店與店、國與國、時期與時期 | ✅ 可用 |
| `settings.html` | 顯示幣、匯率表、JSON / CSV 匯出、JSON 匯入、清空、DB 資訊 | ✅ 可用 |

### 模組化進度（`src/`）

| 層 | 檔案 | 狀態 |
|---|---|---|
| config | `app-config.js`、`constants.js` | ✅ |
| db | `db.js`、`schema.js`、`migrations/v1-to-v2.js` | ✅ |
| db/repositories | `transaction-repo` … `settings-repo`（7 個） | ✅ |
| domain | `money.js`、`models.js`、`ids.js`、`normalization.js` | ✅ |
| domain | `dates.js` | ✅ |
| services | `transaction` / `price` / `dashboard` / `comparison` / `exchange` / `import-export` / `backup` | ✅ |
| ui/components | `nav`、`table`、`form-fields`、`toast`、`modal` | ✅ |
| ui/pages | `dashboard` / `transactions` / `prices` / `compare` / `settings` | ✅ |
| ui/charts | `chart-config.js`、`line-chart.js` | ✅ |
| utils | `csv.js`、`json.js`、`logger.js`、`validators.js` | ✅ |

> 「✅ 可用」= 頁面自己就能跑；模組化是為了之後把頁面邏輯搬進 `src/`，兩者並存不衝突。
>
> 每一層都已補成可執行的實作，不再是 `export {}` 佔位檔。
>
> 頁面控制器（`src/ui/pages/*`）綁定的是五個 HTML 既有的 element id，
> 因此可以在任何一頁的 console 直接 `await (await import('/src/ui/pages/dashboard-page.js')).initDashboardPage()`
> 掛載測試；要正式切換成模組版，只需把 HTML 內嵌 `<script>` 換成一行 `import`。
>
> 執行單元測試：`npm test`（Node 內建 test runner，無需安裝依賴）。

## 本機啟動

**不要用 `file://` 雙擊開啟**：Service Worker 與 `fetch()` 都需要 http/https。

```bash
# 在 repo 根目錄
python3 -m http.server 8000
# 瀏覽器開 http://localhost:8000/index.html
```

若 8000 被佔用，換一個埠即可：`python3 -m http.server 8080`。

## 目錄結構

```text
expense-tracker/
├── index.html                 # Dashboard
├── transactions.html          # 交易錄入 / 列表
├── prices.html                # 物價錄入 / 列表
├── compare.html               # 價格比較
├── settings.html              # 設定 / 匯率 / 備份
├── manifest.webmanifest       # PWA manifest
├── service-worker.js          # 離線快取
├── assets/
│   ├── css/                   # base / layout / components / charts
│   └── icons/icon.svg
├── src/
│   ├── main.js
│   ├── config/                # app-config, constants
│   ├── db/                    # db, schema, repositories/, migrations/
│   ├── domain/                # models, money, dates, ids, normalization
│   ├── services/              # 業務邏輯（交易、物價、聚合、比較、匯入匯出、備份）
│   ├── ui/                    # components/, pages/, charts/
│   └── utils/                 # csv, json, validators, logger
├── data/seed/                 # currencies.json, default-settings.json
├── docs/                      # data-model, export-format, migration-notes
├── tests/fixtures/            # sample-export.json
└── scripts/save.sh            # 一鍵 add + commit + push
```

## 資料模型（要點）

- `id`：UUID v4；交易與物價皆為軟刪除（`deleted_at` 非 null）。
- 日期：`date` 為 `YYYY-MM-DD`，另存 `month_key`（`YYYY-MM`）與 `year_key`（`YYYY`）供聚合。
- 金額三層：`original_currency` + `original_amount_minor` → `exchange_rate` → `base_currency` + `base_amount_minor`。
- 交易分類為兩級：`category` / `subcategory`（餐飲、居住、交通、購物、休閒娛樂、其他）。
- 渠道與平台連動：`channel = offline` 時 `platform` 強制為 `offline`，表單不可選其他平台。

完整欄位與索引見 [`docs/data-model.md`](docs/data-model.md)。

## 匯出格式（遷移契約）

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

規格細節見 [`docs/export-format.md`](docs/export-format.md)。

## Git 工作流（每次改動都 commit + push）

首次：

```bash
# 1) 在 GitHub 建好空的 expense-tracker（不要勾選 README / .gitignore）
git clone https://github.com/<你的帳號>/expense-tracker.git
cd expense-tracker

# 2) 把本專案檔案放進來（或解壓縮到這層）
#    確認在 repo 根目錄可以看到 index.html / README.md
git add -A
git commit -m "chore: 初始版本（5 頁面 + 核心模組）"
git push -u origin main        # 若預設分支是 master，改成 master
```

之後每次改一個細節：

```bash
git add -A
git commit -m "fix: 統一 DB_VERSION 為 2，修正 Dashboard 空白"
git push
```

或用附帶的腳本（會自動檢查是否有改動、沒設定 remote 會提示）：

```bash
./scripts/save.sh "feat: dashboard 加上支出分類環形圖"
```

分支名稱確認：

```bash
git branch --show-current   # main 或 master，push 時用同一個名字
```

## 後續開發順序

1. ~~`src/domain/dates.js` + `src/db/repositories/*`（CRUD 封裝）~~ ✅
2. ~~`src/services/*`：交易、物價、聚合、比較、匯率、匯入匯出、備份~~ ✅
3. ~~`src/ui/*`：元件與頁面控制器~~ ✅（已可掛載，頁面仍用自己的內嵌邏輯）
4. 把五個 HTML 的內嵌邏輯換成 `import` 頁面控制器（行為等價，先做一頁再推廣）
5. Dashboard 加上「支出分類」環形圖（`dashboard-service.buildCategorySeries` 已能供資料）
6. 統一欄位命名：模組層用 `original_amount_minor` / `base_amount_minor`，`prices.html` 仍用 `original_price_minor` / `base_price_minor`
7. 匯率統一讀 `exchange_rates` / `localStorage`，移除各頁硬編碼 `RATE_TO_HKD`
8. ~~單元測試（`money` / `dates` / `normalization` / `dashboard-service`）~~ ✅ 32 個測試全綠

## 授權

本專案採用 [Apache License 2.0](LICENSE)，可自由使用、修改與商用，請保留版權聲明。
