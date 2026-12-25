# 06 · 匯入匯出格式

## CSV 通則
- 編碼 UTF-8（含 BOM，避免 WPS／Excel 開啟中文亂碼），欄位以逗號分隔，含標題列。
- 金額使用**主單位小數**（例如 `1234.50`）；匯出時由最小單位整數換算，匯入後再轉回最小單位整數儲存。
- 日期格式 `yyyy-mm-dd`；幣種為 ISO 代號。
- 匯出標題列與下方各範例 CSV 一致；匯入採欄位映射：標題可對應至系統欄位，無法對應的欄位略過並提示。

## accounts.sample.csv
`account_id,broker_name,account_type,currency,note`

## products.sample.csv
`product_id,product_type,code,name,sector,market,currency,note`

## transactions.sample.csv
`transaction_id,account_id,product_id,type,trade_date,price,quantity,fee,tax,currency,note`

## dividends.sample.csv
`dividend_id,account_id,product_id,ex_date,pay_date,dividend_per_share,total_amount,tax,frequency,currency,next_pay_date,note`

## cashflows.sample.csv
`cashflow_id,account_id,product_id,flow_type,start_date,maturity_date,principal,rate,coupon,frequency,tax,currency,note`

## JSON 備份格式
頂層含 `schemaVersion`（整數）、`exportedAt`（ISO 時間戳）與各 store 陣列；明細金額以 `_minor` 最小單位整數儲存。

## 匯入驗證規則
- 必填欄位缺失則該列標記錯誤，不寫入。
- 帳戶／產品參照不存在時標記錯誤。
- 以自然鍵（帳戶＋產品＋日期＋金額）偵測重複交易，重複者略過並計入批次重複筆數。
- `schemaVersion` 不符時拒絕還原，避免舊版格式覆寫新資料。
