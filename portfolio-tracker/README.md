# Portfolio Tracker

一個純前端、單機優先的個人投資組合與金融產品記錄工具。記錄由 2022 年起每月的股票、ETF、債券、定期存款等產品的買賣交易、股息與利息收入、稅費，並在首頁 Dashboard 彙總呈現。

> 本專案為方案一「純前端單機版」：無後端、無帳號系統，所有業務資料都儲存在自己瀏覽器的 IndexedDB 中，不會上傳到任何伺服器。

## 目前版本（MVP）已實作

- **帳戶**：券商／帳戶的新增、編輯、刪除。
- **產品主檔**：股票、ETF、債券、定期存款，記錄代號、名稱、板塊、市場、幣種。
- **買賣交易**：帳戶／產品選擇、交易型別、日期、單價、數量、手續費、稅費、幣種。
- **股息**：除息日、發放日、每股股息、總額、稅費／手續費、發放週期、下次預計日（依週期自動推算）。
- **現金流**：定存／債券的型別、起息日、到期日、本金、利率、票息／利息、週期、稅。
- **Dashboard**：帳戶／產品／交易／股息／現金流筆數 KPI、目前持倉表、股息分幣種彙總。
- **設定**：基準幣種、主題（淺色／深色／跟隨系統），側邊欄可快速切換淺／深色。
- **備份還原**：一鍵匯出 JSON 備份、由 JSON 覆蓋還原（含 `schemaVersion` 檢查），可一鍵清除所有業務紀錄（保留主題與幣種設定）。
- **CSV 匯出**：帳戶／產品／交易／股息／現金流可個別匯出 CSV（UTF-8 BOM、金額主單位小數），可直接用 WPS／Excel 開啟。
- **產品列表**：點擊表頭（代號、名稱、型別、板塊、市場、幣種）即可排序，活動欄位顯示 ↑／↓ 箭頭，再點切換遞增／遞減；群組欄位內自動按代號排序（數字按數值、英文在後、空值排最後）。
- **測試**：37 個單元測試（money、dates、validation、csv、backup、aggregation、schema、csv-export、sort、env、options）。

## 規劃中（尚未實作）

- 圖表（折線／柱狀／圓餅／日曆）與 Dashboard 收益、已實現／未實現盈虧分析。
- CSV 批量匯入向導（欄位映射、重複交易偵測）。
- 月度快照自動彙總與多幣種匯率換算至基準幣。
- 行業板塊、券商分布等維度分析。

## 技術棧

- 純 HTML + 原生 JavaScript（ES Modules）
- IndexedDB 本地儲存
- PWA（manifest + Service Worker，網路優先快取，可離線使用）
- 無建置步驟、無後端框架、無第三方執行時相依

## 目錄結構

```text
portfolio-tracker/
├─ README.md                  # 本檔：專案總覽、啟動方式、現況與備份提醒
├─ index.html                 # 單頁應用入口：掛載 app shell、載入 src/main.js
├─ docs/                      # 設計與規格文件
├─ public/                    # 靜態資源與 PWA 檔案（manifest、sw.js）
├─ src/
│  ├─ main.js                 # 啟動入口：初始化 DB、router、shell、註冊 SW
│  ├─ app/                    # 應用外殼與路由
│  ├─ core/                   # 與業務無關的核心工具與資料層
│  ├─ modules/                # 業務模組（accounts/products/transactions/...）
│  ├─ ui/                     # 通用 DOM 元件與 CRUD 工廠
│  ├─ charts/                 # 圖表元件封裝（規劃中）
│  ├─ styles/                 # 樣式
│  └─ assets/                 # 圖片、字型等靜態資產
├─ samples/                   # 匯入範例 CSV
├─ scripts/                   # 本機提交輔助腳本
└─ tests/                     # 單元測試、整合測試、測試固定資料
```

各檔案與目錄的職責說明見 `docs/` 下的規格文件，尤其是 `02-data-model.md`、`03-field-dictionary.md`、`05-dashboard-metrics.md`、`06-import-export-format.md`。

## 本地啟動

ES Modules 無法直接用 `file://` 開啟，需要在專案目錄跑一個靜態伺服器：

```bash
# 建議：內附開發伺服器（回應 no-store，覆蓋檔案後重新整理即生效）
npm run dev

# 或任一靜態伺服器
python3 -m http.server 8080
```

然後瀏覽器打開 <http://localhost:8080>。

本機 `localhost` 環境不會註冊 Service Worker，舊 SW 與快取會在載入時自動清除；正式部署才啟用 PWA 離線快取。

## 測試

```bash
npm test
# 或
node --test "tests/unit/*.test.js"
```

## 資料與隱私

- 所有交易、股息、現金流、快照都存在瀏覽器 IndexedDB，**不會進入 GitHub repo**。
- repo 只存放程式、文件、靜態資源、範例 CSV 與測試資料。
- 清除瀏覽器資料會一併刪除 IndexedDB，請定期用「匯出 JSON 備份」留存。

## 備份與還原

- **匯出備份**：下載 JSON，命名建議 `portfolio-backup-YYYYMMDD-HHmm.json`。
- **還原備份**：檢查 `schemaVersion` → 驗證 → 確認後覆蓋還原。
- 詳見 `docs/07-backup-restore.md`。

## Git 約定

- 每次改動完成後，由開發者在 Terminal 手動 `git commit` 與 `git push`。
- Commit message 一律使用**英文、簡潔**，採用 conventional commits 前綴（`feat` / `fix` / `chore` / `docs`）。
- 範例：`feat: add accounts module`、`fix: correct dividend tax rounding`、`docs: draft data model`。
- 推送流程：push 前先 `git pull --rebase`，push 後再 `git pull` 一次保持同步。

### 一鍵提交腳本

`scripts/save.sh` 會依序執行 `git add -A` → `commit` → `pull --rebase` → `push` → `pull`，並先檢查是否在 repo 內、有無 `origin`、是否有改動（避免空 commit）：

```bash
./scripts/save.sh "feat: add accounts module"
```

也可以不用腳本，手動執行：

```bash
git add -A
git commit -m "feat: add accounts module"
git pull --rebase
git push
git pull
```
