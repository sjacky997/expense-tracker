// 共用列舉與顯示標籤。

export const CURRENCIES = ["HKD", "USD", "SGD", "CNY", "EUR", "GBP", "JPY"];

export const PRODUCT_TYPES = [
  { value: "stock", label: "股票" },
  { value: "etf", label: "ETF" },
  { value: "bond", label: "債券" },
  { value: "fixed_deposit", label: "定期存款" },
];

export const TXN_TYPES = [
  { value: "buy", label: "買入" },
  { value: "sell", label: "賣出" },
  { value: "fee", label: "手續費" },
  { value: "tax", label: "稅費" },
  { value: "deposit", label: "定存存入" },
  { value: "maturity", label: "到期拿回" },
  { value: "coupon", label: "債券票息" },
  { value: "interest", label: "定存利息" },
];

export const FLOW_TYPES = [
  { value: "interest", label: "定存利息" },
  { value: "coupon", label: "債券票息" },
  { value: "maturity", label: "到期本金" },
];

export const FREQUENCIES = [
  { value: "monthly", label: "每月" },
  { value: "quarterly", label: "每季" },
  { value: "semi_annual", label: "每半年" },
  { value: "annual", label: "每年" },
  { value: "irregular", label: "不定期" },
];

// 香港常見券商；__other__ 為「其他（自訂）」觸發選項。
export const BROKERS = [
  { value: "富途牛牛（Futu）", label: "富途牛牛（Futu）" },
  { value: "老虎證券（Tiger Brokers）", label: "老虎證券（Tiger Brokers）" },
  { value: "IBKR（Interactive Brokers）", label: "IBKR（Interactive Brokers）" },
  { value: "Webull（微牛）", label: "Webull（微牛）" },
  { value: "長橋證券（Longbridge）", label: "長橋證券（Longbridge）" },
  { value: "雪球證券（Snowball）", label: "雪球證券（Snowball）" },
  { value: "凱基證券（KGI）", label: "凱基證券（KGI）" },
  { value: "耀才證券（Bright Smart）", label: "耀才證券（Bright Smart）" },
  { value: "__other__", label: "其他（自訂）" },
];

export const ACCOUNT_TYPES = [
  { value: "現金帳戶", label: "現金帳戶" },
  { value: "保證金帳戶（融資）", label: "保證金帳戶（融資）" },
  { value: "企業／機構帳戶", label: "企業／機構帳戶" },
  { value: "其他", label: "其他" },
];

export function labelOf(options, value) {
  const hit = (options || []).find((o) => o.value === value);
  return hit ? hit.label : value ?? "";
}
