# 02 · 資料模型

## 實體關係
- 一個帳戶（account）可有多筆交易、股息、現金流。
- 一個產品（product）可出現在多筆交易、股息、現金流。
- 交易參照帳戶與產品；股息、現金流同樣參照帳戶與產品。
- 月度快照按月獨立彙總，不直接即時聯動明細。

## IndexedDB stores
| Store | 對應模組 | 內容 |
|---|---|---|
| `accounts` | accounts | 券商與帳戶 |
| `products` | products | 產品主檔與行業板塊 |
| `transactions` | transactions | 買賣交易與費用、稅費 |
| `dividends` | dividends | 股息與稅費／手續費 |
| `cashflows` | cashflows | 定存、債券、利息、票息、到期 |
| `prices` | transactions / dashboard | 月末價格、買入／賣出價 |
| `fxRates` | core/fx | 幣種對基準幣匯率 |
| `monthlySnapshots` | snapshots | 每月資產與收益快照 |
| `settings` | settings | 基準幣、備份提醒等設定 |
| `importBatches` | import-export | 匯入批次與重複偵測記錄 |

## 主鍵與參照
- 各 store 主鍵為系統產生的 `id`（見 `core/id.js`）。
- 明細記錄以 `account_id`、`product_id` 參照對應實體；參照不存在時於驗證層提示。
- `importBatches` 記錄批次 `id`、來源檔名、寫入筆數、匯入時間與重複略過筆數。

## 月度快照口徑
- 快照以 `yyyy-mm` 為鍵。
- 總資產 = 現金 + 持倉成本／市值（依設定口徑）。
- 已實現盈虧來自已平倉交易；未實現盈虧來自未平倉持倉以月末價估計。
- 股息收入、稅費／手續費、現金流按月加總。

## 備份 JSON 頂層結構
```json
{
  "schemaVersion": 1,
  "exportedAt": "2026-12-24T00:00:00+08:00",
  "accounts": [],
  "products": [],
  "transactions": [],
  "dividends": [],
  "cashflows": [],
  "prices": [],
  "fxRates": [],
  "monthlySnapshots": [],
  "settings": []
}
```
