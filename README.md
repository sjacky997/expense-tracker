# expense-tracker（記帳本）

本地優先的個人記帳 + 物價比較工具。純前端、無後端、資料存在瀏覽器 IndexedDB，
完整資料可一鍵匯出成 JSON，方便日後遷移到有後端的方案二 / 方案三。

- 基準幣：**HKD**（金額一律以整數最小單位 `amount_minor` 儲存，避免浮點誤差）
- 前端：原生 HTML / CSS / JavaScript（ES Module 結構預留）+ Chart.js 4（CDN）
- 儲存：IndexedDB `expense_tracker_db`（目前版本 **v2**）
- 主題：淺色 / 深色，預設跟隨系統，可手動切換（存在 `localStorage.expense_tracker_theme`）

## 目前狀態

五個頁面皆為「自包含」版本（CSS 與邏輯內嵌在各自的 HTML），可直接在瀏覽器開啟使用；
`src/` 下是模組化重構的骨架，已完成的模組見下表。

| 頁面 | 功能 | 狀態 |
|---|---|---|
| `index.html` | Dashboard：月 / 年收支曲線、顯示幣切換、示例資料 | ✅ 可用 |
| `transactions.html` | 交易錄入（線下 / 網購、多幣、匯率可手動覆寫、兩級支出分類）、篩選、軟刪除 | ✅ 可用 |
| `prices.html` | 物價觀察錄入（商品 / 規格 / 店 / 國家、匯率可手動覆寫） | ✅ 可用 |
| `compare.html` | 價格比較：店與店、國與國、時期與時期 | ✅ 可用 |
| `settings.html` | 顯示幣、匯率表、JSON / CSV 匯出、JSON 匯入、清空、DB 資訊 | ✅ 可用 |
| 全站 | 深色模式：右上角 🌙 / ☀️ 切換，跟隨系統或記住選擇；圖表配色同步 | ✅ 可用 |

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

## 交易表單的渠道規則

「渠道」選 **線下** 時，只屬於網購／預約的兩個欄位會被鎖住並清空（買線下服務同樣用不到）：

| 欄位 | 線下 | 網購 |
|---|---|---|
| 平台 `#fPlatform` | 固定 `offline`、不可選 | 可選各平台（`offline` 選項反灰） |
| 連結 `#fUrl` | `disabled`、清空、提示「線下交易不適用」 | 可填（商品頁或預約頁），可留空 |
| 運費（原幣）`#fShipping` | `disabled`、清空、提示「線下交易不適用」 | 可填，預設 0（服務可留空） |

`handleSubmit()` 另有一層守門：線下時 `shipping_fee_minor` 強制 0、`product_url` 強制空字串，
所以即使有人用 DevTools 解鎖輸入框，也不會把這兩個值寫進 IndexedDB。

## 轉帳與信用卡分期

### 為什麼繳卡數是「轉帳」不是「支出」

刷卡當下已經記過一次支出，繳卡數只是把錢從銀行搬到信用卡，如果再記一次支出就會重複計開支。
所以交易類型多了第三種 **轉帳**（`type = 'transfer'`），只記「從 → 到」，不進收支統計：

- 表單切到「轉帳」時，渠道／平台／店名／產品或服務／分類／數量／連結／運費全部隱藏並取消必填，
  改顯示「從」「到」兩個欄位（皆必填，有 `<datalist>` 自動提示用過的帳戶）。
- 寫入時 `channel`、`platform`、`category`、`store_name` 一律清空，金額只放在
  `transfer_from` / `transfer_to`。
- 列表的分類欄顯示「銀行戶口 → Visa 1234」，渠道欄顯示「—」，小計多一欄「轉帳」（不計入淨額）。

### 分期計劃（算「還有幾期」）

分期還款需要「計劃」物件才有辦法算剩餘期數，所以交易頁頂部有一張 **分期付款** 卡（可收合）：

1. 「新增分期」填：信用卡、項目、總金額（含手續費）、期數、（可選）每期金額、首期年月、繳款來源、幣別。
2. 卡片即時顯示：進度 `3/24 期`、未還金額、下一期月份與金額、清數月份，以及一條進度條。
3. 點「排程」展開每一期：`第 7/24 期 · 2027-01`、金額、狀態（已繳／未繳／逾期），
   每格有「標記已繳」或「撤銷」。

### 逐期自訂金額（首期含手續費）

勾選表單的「逐期自訂金額」後，會展開每期一個輸入格（期數多少就幾格，預設帶入均攤結果），
適合首期加手續費、或某幾期金額不同的個案：

- 下方即時顯示「逐期合計 …，與總金額相符 / 相差 …（多或少）」
- **合計必須等於總金額**，差一元都會被擋下並提示差額，避免總額對不上
- 沒手改過的話，改總金額／期數／每期金額／幣別會自動重算；手改過就只更新差額提示，不會蓋掉你的數字
- 除不盡的零頭不用自己算：合計不符時會出現「差額補到尾期」按鈕，一按就把差額塞進最後一期
- 存成 `period_amounts`（整數最小單位陣列，長度 = 期數）；取消勾選即回到均攤

卡片右邊的「編輯」可以把整個計劃（金額、期數、首期、逐期金額）叫回表單修改；
若計劃已有繳款紀錄又改了期數，會先確認「已繳的 N 期編號可能對不上」。

計算規則：

- 剩餘期數 = 總期數 − 已繳筆數；未還金額 = 總金額 − Σ 已繳（下限 0）
- 清數月 = 首期月 + 期數 − 1
- 每期金額預設均攤、**尾期補差額**（除不盡不會少幾毛）；有 `period_amounts` 時優先用逐期金額，
  但只在「長度合期數且加總等於總額」時才採用，否則自動退回均攤
- 逾期 = 期別月份早於本月且未繳
- 「標記已繳」不是另存計數器，而是產生一筆 `type='transfer'` 的交易並帶 `plan_id` + `period_no`；
  所以已繳狀態完全由交易紀錄推導，撤銷就是軟刪除那筆轉帳，兩邊永遠一致

儲存位置：分期計劃放在 **獨立 IndexedDB** `expense_tracker_plans` v1（store `installment_plans`），
不動主 DB `expense_tracker_db` 的版本，避免五頁版本不同步造成 `VersionError`。
設定頁的匯出／匯入／清空都已涵蓋 `installment_plans`。

分期計劃的匯出有三條路：

- **匯出完整 JSON**：`data.installment_plans` 帶走整個計劃物件（含 `period_amounts` 逐期金額），
  匯入時寫回獨立 DB（同 id 覆蓋）；已繳期數由帶 `plan_id` 的轉帳推導，所以還原後進度、逾期都正確
- **匯出交易 CSV**：已繳的轉帳多三欄 `plan_title`（卡名 · 項目）、`plan_id`、`period_no`，可對回哪個計劃的第幾期
- **匯出分期計劃 CSV**（`installment-plans-YYYYMMDD-HHMM.csv`）：一個計劃一列，金額已換成主幣單位
  （`6000.00` 而非 `600000`），欄位為
  `card_name, title, currency, total, periods, per_period, period_amounts, paid_count, paid_amount, remaining_amount, next_period_month, first_period, payoff_month, payment_account, created_at`；
  `period_amounts` 只在有逐期自訂金額時填，以 ` / ` 分隔

> 尚未做（刻意留給下一輪）：Dashboard 上的逾期提示（目前只在交易頁）。

## Dashboard 年月選擇

Dashboard 的「月／年」兩段切換各自有一份年份清單，規則統一在 `availableYears()`：

- 一律從 **2024** 年起，到「今年 + 5 年」（2026 年開啟時即 2024–2031）
- 任何有交易資料的年份都會保留（即使早於 2024 或遠於 2031）
- 排序一律新 → 舊，預設停在今年

「月」檢視用的是自訂面板（不是瀏覽器原生 `<input type="month">`，原生面板的年份範圍無法控制）：
點 `2026年12月 ▾` 開面板 → 年份下拉 / `‹ ›` 換年 → 點月份即套用；有資料的月份下方有小圓點，
底部「本月」快速回到當月。

## 深色模式

五個頁面共用一支 `assets/js/theme.js`，在 `<head>` 內以阻塞式載入，
所以 `<html data-theme>` 會在第一次繪製前就設好，不會有白閃。

- 切換：右上角 `🌙 / ☀️` 按鈕（`#themeToggle`）
- 偏好：`localStorage['expense_tracker_theme']`，值為 `light` / `dark` / `auto`
- 未設定時走 `auto`，跟隨 `prefers-color-scheme`，系統換主題會即時跟著換
- 色票全部是 CSS 變數，深色只覆寫變數（`html[data-theme="dark"] { ... }`），元件樣式不用重寫
- 圖表：`AppTheme.palette()` 讀 CSS 變數給 Chart.js，切換時用同一份資料原地重繪（不重讀 DB）

要在新頁面接上，只要三件事：

```html
<script src="./assets/js/theme.js"></script>   <!-- head 內 -->
<button class="btn btn-icon" id="themeToggle" type="button" aria-label="切換深色模式">🌙</button>
<script>AppTheme.onChange(() => redraw());</script>  <!-- 有圖表才需要 -->
```

## Dashboard 分期提示

Dashboard 在收支卡下方多一張「信用卡分期」卡（沒有計劃時整張隱藏），資料直接讀
`expense_tracker_plans`，跟交易頁共用同一份計劃，不需要同步：

- 標題列籌碼：`本月（2026年12月）應繳 HK$1,233.33`（本月到期且未繳的合計，全部繳完顯示「已繳清」）
  與紅色的 `逾期 5 期 · HK$2,500.00`
- 每張卡一列：卡名／項目、`進度 3/24 期`、本月應繳、`逾期 5 期：2026-07、2026-08…`、下一期、清數月、「管理」連到交易頁
- 逾期計法：期別月份早於本月且未繳（與交易頁一致）
- 金額：列內用計劃自己的幣別顯示，頂部合計按固定匯率折算成 HKD
- 逐期自訂金額（`period_amounts`）同樣生效，讀取規則與交易頁相同：不合規格就退回均攤

## Dashboard 低分支出提示

Dashboard 在分期卡下方多一張「低分支出」卡（沒有 1–2 星的支出時整張隱藏）：

- 只列**支出**且 `rating` 為 1 或 2 的交易，金額按 HKD 折算（跨幣別才可比）
- 範圍跟著 Dashboard 的選擇走：月檢視看該月、年檢視看該年
- 標題籌碼：`2026年12月 2 筆 · HK$330.00`
- 每列：產品／服務名、店名 · 日期、星星、HKD 金額、評語（沒有評語就退回交易備註）
- 按金額由大到小排，先看到最貴的「買錯了」

## Service Worker（離線與更新提示）

- 註冊寫在 `assets/js/theme.js` 尾段，五個頁面都會載入，因此都會註冊；`file://` 開檔不註冊
- 快取版本 `service-worker.js` 的 `VERSION`（現為 `v19`），`activate` 時清掉非當前版本
- **更新流程**：新版安裝完成但未接管時，畫面底部跳「記帳本有新版本，重新載入即會更新」，
  按「重新載入」才 `postMessage('SKIP_WAITING')` + reload；按「稍後」就先留在舊版。
  SW 的 `install` 不再自動 `skipWaiting()`，所以不會靜默換版、也不會新舊檔混用
- 預先快取清單只列實際存在的檔案（`assets/icons/icon.svg`，非 192/512 png），單檔失敗不影響安裝
- 第一次註冊（還沒有 controller）不會跳提示
- 可離線使用、可從 Chrome 安裝成獨立 App（`manifest.webmanifest` 的 `display: standalone`）

清快取或除錯：DevTools → Application → Service Workers → 勾 `Bypass for network` 或按 `Unregister`，
**不要按 `Clear site data`**，那會連 IndexedDB 的記帳資料一起清掉。

## 產品 / 服務評價（1–5 星）

評的是「產品或服務」，不是單筆交易：星星寫在交易上，物價／比較頁按名稱匯總。
交易表單的欄位名為「產品 / 服務」（買剪髮、維修、課程這類服務就填服務名），
底層存的是原本的 `product_name`，舊資料不必搬。

- 交易頁列表多一欄「評價」：只有「支出 + 有產品／服務名」可以評；點第 N 顆星即存，**再點同一顆就取消**（回到未評）
- 已評分的列多一個 ✎ 小按鈕，可寫一行評語（例：用兩次就壞）
- 只允許 1–5 星，不設「不值評價」；覺得不值就給 1 星 + 評語，
  避免「懶得評」與「很差」混成同一個值把平均拉歪
- 收入、轉帳、沒有產品名的交易顯示 `—`
- 物價頁頂部「產品 / 服務評價」卡：可直接點星評分（星星寫在該名稱**最近一筆**支出交易上，
  與交易頁共用同一份資料）；旁邊顯示平均星、評分次數、最近一次（日期 · 店 · 星 · 評語）
- 比較頁選了商品後，控制卡下方顯示 `★★★★☆ 4.3 星 · 5 次評價`（有評語會一併顯示）
- 資料寫在 `transactions` 上：`rating`（1–5 或 `null`）、`rating_note`、`rated_at`；
  **加欄位不需要升 DB 版本**（只有新增 index 才要升）
- 匯出交易 CSV 多了 `rating` / `rating_note` / `rated_at` 三欄
- 聚合規則：同一名稱（trim + 忽略大小寫）合併，所以「剪髮」評多次只算一個項目；已軟刪除的交易不計
- 暫不做：評分排行、按星數篩選（要 index 就要升 DB 版本）

## 手動匯率（自動 / 手動）

匯率是浮動的，內建匯率表只是「大概值」。要記當時真實折算，就在匯率欄切「手動」。

- **交易頁**：幣別旁的匯率欄有 `自動 / 手動` 兩段按鈕。
  - 自動：唯讀，帶入設定頁匯率表的值（`rateFor()`），表變了下次新記錄才會跟著變
  - 手動：解鎖輸入，填當日實際結算價；下方小字顯示 `手動匯率 1.0853（比參考 1.08 +0.49%）`，打錯小數點一眼看出
  - 填 0 或負數會提示「請輸入大於 0 的數字」並擋住儲存；HKD 是基準幣，匯率固定 1，手動鈕停用
  - 折算即時預覽：`HKD 折算：HK$108.53（匯率 1.0853 · 手動）`
- **物價頁**：同一個 `自動 / 手動` 切換，額外在提示列直接算給你看 `· 折算 HK$13.02`，
  所以出國買東西記價格時，可以順手把當時匯率一起存下來
- **寫入欄位**：`exchange_rate`（這筆實際用的）、`exchange_rate_source`（`auto` / `manual`）、
  `exchange_rate_date`（＝交易日）。每次記錄都把匯率與折算結果固定下來，之後改匯率表不會回頭重算歷史
- **核對**：交易列表匯率欄對 `manual` 的列加「手動」小標；篩選列多了「匯率」下拉
  （全部 / 手動輸入 / 自動參考）。「自動參考」包含匯入的訂單與升級前的舊資料（沒有 `exchange_rate_source`）
- **比較頁**用的是存下來的 `base_amount_minor`，所以物價的歷史比較不會被後來的匯率表改動影響
- 匯出交易 CSV 多一欄 `exchange_rate_source`；舊資料該欄留空

## 匯入網購訂單 JSON（淘寶／京東／Amazon 等）

設定頁第 3.5 張卡「匯入網購訂單 JSON」，把平台匯出的訂單檔直接變成交易。
**通用映射版**：不綁定任何一家的 schema，上傳後由程式偵測再讓你確認。

- 找訂單陣列：頂層陣列，或 `orders` / `orderList` / `data` / `list` / `items` / `records` 等巢狀鍵（最多遞迴 4 層）
- 自動猜欄位（簡體鍵名會先轉繁再比對）：日期、金額、子單金額、商品、店鋪、訂單號、子單號、數量、運費、連結、幣別；
  下拉可自行改，**必填只有日期與金額**
- 一單多件：選「商品明細欄位」（如淘寶的 `商品列表`）。子件有價格就用子件價格，總額與父層實付不一致時按比例縮放、尾差補最後一件；
  子件沒價格就按件數平均拆帳。運費平均分攤，除不盡的尾差給第一件。單件訂單會自動回退用父層的鍵
- 金額單位可選「原始檔用元」或「原始檔用分」；日期支援 `2026-12-01`、`2026/12/01`、`2026年12月1日`、10/13 位時間戳
- 寫入的交易：`type=expense`、`category=購物`、`subcategory=網購`、`channel=online`，
  另存 `source`（來源代號，預設 `taobao`）、`external_id`、`import_batch_id`、`imported_at`
- 去重鍵 `external_id` = `訂單號|子單號`（沒有訂單號就用 `日期|金額|商品|序號`）
- 兩種匯入方式：
  - **取代同來源舊資料**（建議）：先把 `source` 相同的舊交易軟刪除，再寫入這批；等於「這個平台以最新匯出為準」
  - **只新增**：不動舊資料，`external_id` 已存在就跳過
- 匯入前會自動下載一份完整 JSON 備份（`exportJson()`），確認下載成功才繼續
- 匯入紀錄存在 `localStorage` 的 `expense_import_batches`（保留最近 20 批），每批可「撤銷」＝把該批寫入的交易軟刪除
- 匯出交易 CSV 多了 `source` / `external_id` / `import_batch_id` 三欄

注意兩點：

1. 網站沒有「待付款／待發貨／已簽收／退款中／交易關閉」這些狀態，匯出檔請只留**已付款**的訂單，匯入時也不做狀態過濾
2. 「取代同來源」會把同來源舊交易連同其上的**評分／評語一起軟刪除**；想保住評分就用「只新增」，
   或先確認備份已下載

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
│   ├── js/theme.js            # 深色模式（light / dark / auto）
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
- 匯率來源：交易表單的匯率欄可切「自動 / 手動」。自動＝讀設定頁匯率表（`rateFor()`）；手動＝逐筆輸入當日實際匯率（適合匯率浮動時確保折算真實）。寫入時記 `exchange_rate_source`（`auto` / `manual`）與 `exchange_rate_date`（＝交易日），歷史金額因此固定，不會因日後改匯率表而被重算。HKD 為基準幣，匯率固定 1，手動選項停用。
- 交易分類為兩級：`category` / `subcategory`（餐飲、居住、交通、購物、休閒娛樂、其他）。
- 渠道與平台連動：`channel = offline` 時 `platform` 強制為 `offline`，表單不可選其他平台。
- 轉帳：`type = 'transfer'`，用 `transfer_from` / `transfer_to` 記錄流向；若由分期產生，另帶 `plan_id` / `period_no`。
- 分期計劃：獨立 DB `expense_tracker_plans`（v1，store `installment_plans`，keyPath `id`），欄位 `card_name`、`title`、`total_minor`、`periods`、`per_period_minor`、`period_amounts`（可選，逐期金額）、`first_period`、`payment_account`、`currency`。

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
    "price_observations": [],
    "installment_plans": []
  }
}
```

`installment_plans` 來自獨立 DB `expense_tracker_plans`，匯出時一併帶上（舊備份沒有這個鍵也能匯入）。
匯出完成的提示會顯示「N 筆交易 · M 個分期計劃」；若分期 DB 讀取失敗，會明確跳出警告
（備份照樣下載，但裡面的 `installment_plans` 是空的）。

### 匯出範圍（來源／月份／已刪除）

匯出卡上方有三個篩選，**匯出完整 JSON** 與 **匯出交易 CSV** 都會套用：

- **匯出來源**：全部／各來源（`taobao`、`jd`、`amazon`…，由現有交易的 `source` 自動列出）／「手動錄入（無來源）」
- **匯出月份**：全部／各月份（由 `month_key` 自動列出，新到舊）
- **已刪除資料**：預設「包含（完整備份）」；選「不包含」才會把軟刪除的資料濾掉

> 預設值意味著：**匯出的筆數一定比畫面上多**，因為畫面上看不到軟刪除的列。
> 兩份匯出的完成提示現在都寫成「11 筆交易（1 有效 · 10 已刪除）」，JSON 與 CSV 用同一句式，
> 交易 CSV 第一欄也加上 `status`（有效／已刪除），一眼就能對回畫面。

規則：

- 預設三項都是「全部 + 包含」＝**全量匯出**，行為與舊版完全一樣，`filters` 鍵不會出現
- 一旦任何一項不是「全部」或改成「不含已刪除」，就會被視為**已篩選**：
  - 檔名加後綴，例如 `expense-tracker-taobao-2026-12-20261224-1353.json`、
    `transactions-taobao-2026-12-no-deleted-20261224-1353.csv`
  - JSON 多一個 `filters` 鍵記錄 `source`、`month`、`include_deleted`
  - 提示會加「· 已套用匯出篩選」，而且**不會**更新「上次匯出」時間（只有全量才算備份）
- 只篩 `transactions`；`price_observations` / `products` / `stores` 沒有來源與月份概念，維持全量
- **匯出分期計劃 CSV 一律全量**，不受篩選影響
- 網購訂單匯入前的自動安全備份走的是 `exportJson(true)`，**永遠全量**，不會因為畫面篩選而備份不齊

### 示例資料與「預設模板」標記

「載入示例資料」寫入的交易與物價都帶 `is_sample: true`。這些是 demo 資料，不是真實紀錄：

- 刪除示例資料時（交易頁／物價頁的刪除鈕），程式會自動把該筆 `note` 標成或附加 `預設模板`
- 之前已刪掉的示例資料（改動前刪、沒有 `is_sample` 標記）不需要手動處理：交易頁／物價頁一載入就會自動比對示例清單（日期＋店＋商品／規格＋幣別＋金額），對得上的補上 `is_sample`，已刪除的順手標成 `預設模板`，冪等、只跑一次有變化時才提示
  - 只動「示例清單裡對得上」的紀錄，你刪掉的真實消費不會被誤標；原本有備註會保留並變成 `原文 · 預設模板`
  - 會先跳出確認框列出「N 筆交易、M 筆物價」；重按不會重複加
- 標記後，匯出的 JSON／CSV 在 `note` 欄就看到「預設模板」，一眼分得出哪些不是真實消費

### 交易 CSV（Excel 用）

`transactions-YYYYMMDD-HHMM.csv`，UTF-8 帶 BOM，按日期排序，欄位順序：

```
status, date, type, category, subcategory, channel, platform, store_name, product_name,
original_currency, original_amount, exchange_rate, exchange_rate_source,
base_currency, base_amount, note,
plan_title, plan_id, period_no,
rating, rating_note, rated_at, source, external_id, import_batch_id, deleted_at
```

`status` 只有兩個值：`有效` / `已刪除`（後者代表 `deleted_at` 有值）。放第一欄是為了在 Excel
直接篩 `有效` 就等於畫面上看到的清單；`deleted_at` 仍保留在最後一欄，欄位契約不變。

金額欄（`original_amount` / `base_amount`）是**主單位小數**，直接就是元（例：`100.00`、`21492 → 214.92`），
Excel 打開即讀、也可直接加總。資料庫與 JSON 備份內部仍存最小單位整數（`*_minor`），精確度不受影響；
CSV 不輸出 `*_minor`，避免 `10000` 被誤看成「一萬」。JPY／KRW 沒有小數，欄位就是整數金額。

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

個人專案，未指定授權。若之後要公開，建議加上 MIT License。
