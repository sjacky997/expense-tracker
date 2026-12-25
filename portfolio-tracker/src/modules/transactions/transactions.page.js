import { renderCrud } from "../../ui/crud.js";
import * as service from "./transactions.service.js";
import { accountOptions, productOptions, accountMap, productMap } from "../shared/options.js";
import { labelOf, TXN_TYPES } from "../../core/constants.js";
import { formatMinor } from "../../core/money.js";

let acc = {};
let prd = {};

const money = (minor, currency) => (minor == null ? "—" : formatMinor(minor, currency));

export function mount(root) {
  renderCrud(root, {
    title: "交易",
    service,
    loadAccounts: async () => { acc = await accountMap(); return accountOptions(); },
    loadProducts: async () => { prd = await productMap(); return productOptions(); },
    fields: [
      { key: "account_id", label: "帳戶", type: "account", required: true },
      { key: "product_id", label: "產品", type: "product", required: true },
      { key: "type", label: "交易型別", type: "txn_type", required: true },
      { key: "trade_date", label: "日期", type: "date", required: true },
      { key: "price", label: "單價", type: "money", recordKey: "price_minor", currencyKey: "currency" },
      { key: "quantity", label: "數量", type: "number" },
      { key: "fee", label: "手續費", type: "money", recordKey: "fee_minor", currencyKey: "currency" },
      { key: "tax", label: "稅費", type: "money", recordKey: "tax_minor", currencyKey: "currency" },
      { key: "currency", label: "幣種", type: "currency", required: true },
      { key: "note", label: "備註", type: "text", fullWidth: true },
    ],
    columns: [
      { label: "帳戶", render: (r) => acc[r.account_id] || r.account_id },
      { label: "產品", render: (r) => prd[r.product_id] || r.product_id },
      { label: "型別", render: (r) => labelOf(TXN_TYPES, r.type) },
      { key: "trade_date", label: "日期" },
      { label: "單價", render: (r) => money(r.price_minor, r.currency) },
      { key: "quantity", label: "數量" },
      { label: "手續費", render: (r) => money(r.fee_minor, r.currency) },
      { label: "稅費", render: (r) => money(r.tax_minor, r.currency) },
      { key: "currency", label: "幣種" },
    ],
  });
}
