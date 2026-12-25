# 03 · 欄位字典

## 通用約定
- 金額欄位在 JSON / IndexedDB 以**最小單位整數**儲存（欄位後綴 `_minor`）；CSV 匯入匯出用主單位小數。
- 日期格式 `yyyy-mm-dd`；時間戳為 ISO 8601。
- 幣種 ISO 代號，預設 `HKD`。

## 產品型別 `product_type`
| 值 | 說明 |
|---|---|
| `stock` | 股票 |
| `etf` | 交易所買賣基金 |
| `bond` | 債券 |
| `fixed_deposit` | 定期存款 |

## 交易型別 `side` / `type`
| 值 | 說明 |
|---|---|
| `buy` | 買入 |
| `sell` | 賣出 |
| `fee` | 手續費 |
| `tax` | 稅費 |
| `deposit` | 定存存入／本金 |
| `maturity` | 到期拿回本金 |
| `coupon` | 債券票息 |
| `interest` | 定存利息 |

## 股息週期 `frequency`
| 值 | 說明 |
|---|---|
| `monthly` | 每月 |
| `quarterly` | 每季 |
| `semi_annual` | 每半年 |
| `annual` | 每年 |
| `irregular` | 不定期 |

## accounts
| 欄位 | 型別 | 必填 | 說明 |
|---|---|---|---|
| `id` | string | 是 | 唯一識別碼 |
| `broker_name` | string | 是 | 券商／帳戶名稱；下拉可選香港常見券商，或選「其他（自訂）」自行輸入 |
| `account_type` | string | 否 | 帳戶類型：現金帳戶／保證金帳戶（融資）／企業／機構帳戶／其他 |
| `currency` | string | 否 | 帳戶預設幣種（僅參考，不限制買入其他幣種；實際幣種記在產品與各筆明細） |
| `note` | string | 否 | 備註 |

## products
| 欄位 | 型別 | 必填 | 說明 |
|---|---|---|---|
| `id` | string | 是 | 唯一識別碼 |
| `product_type` | enum | 是 | 產品型別 |
| `code` | string | 是 | 代號／代碼 |
| `name` | string | 是 | 產品名稱 |
| `sector` | string | 否 | 行業板塊 |
| `market` | string | 否 | 市場（如 HK、US） |
| `currency` | string | 是 | 計價幣種 |
| `note` | string | 否 | 備註 |

## transactions
| 欄位 | 型別 | 必填 | 說明 |
|---|---|---|---|
| `id` | string | 是 | 唯一識別碼 |
| `account_id` | string | 是 | 參照帳戶 |
| `product_id` | string | 是 | 參照產品 |
| `type` | enum | 是 | 交易型別 |
| `trade_date` | date | 是 | 交易日期 |
| `price_minor` | int | 否 | 單價（最小單位） |
| `quantity` | number | 否 | 數量 |
| `fee_minor` | int | 否 | 手續費（最小單位） |
| `tax_minor` | int | 否 | 稅費（最小單位） |
| `currency` | string | 是 | 幣種 |
| `note` | string | 否 | 備註 |

## dividends
| 欄位 | 型別 | 必填 | 說明 |
|---|---|---|---|
| `id` | string | 是 | 唯一識別碼 |
| `account_id` | string | 是 | 參照帳戶 |
| `product_id` | string | 是 | 參照產品 |
| `ex_date` | date | 否 | 除息日 |
| `pay_date` | date | 是 | 發放日 |
| `dividend_per_share_minor` | int | 否 | 每股股息 |
| `total_amount_minor` | int | 是 | 股息總額 |
| `tax_minor` | int | 否 | 稅費／手續費（預扣稅、股息稅、公司行動服務費、登記過戶費等扣除項目，最小單位） |
| `frequency` | enum | 否 | 發放週期 |
| `currency` | string | 是 | 幣種 |
| `next_pay_date` | date | 否 | 下次預計發放日 |
| `note` | string | 否 | 備註 |

## cashflows
| 欄位 | 型別 | 必填 | 說明 |
|---|---|---|---|
| `id` | string | 是 | 唯一識別碼 |
| `account_id` | string | 是 | 參照帳戶 |
| `product_id` | string | 是 | 參照產品 |
| `flow_type` | enum | 是 | `interest` / `coupon` / `maturity` |
| `start_date` | date | 否 | 起息日 |
| `maturity_date` | date | 否 | 到期日 |
| `principal_minor` | int | 否 | 本金（最小單位） |
| `rate` | number | 否 | 年利率／票息率（%） |
| `coupon_minor` | int | 否 | 每期票息／利息 |
| `frequency` | enum | 否 | 付息週期 |
| `tax_minor` | int | 否 | 稅 |
| `currency` | string | 是 | 幣種 |
| `note` | string | 否 | 備註 |
