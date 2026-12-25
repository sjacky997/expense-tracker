import { renderCrud } from "../../ui/crud.js";
import * as service from "./dividends.service.js";
import { accountOptions, productOptions, accountMap, productMap } from "../shared/options.js";
import { labelOf, FREQUENCIES } from "../../core/constants.js";
import { formatMinor } from "../../core/money.js";

let acc = {};
let prd = {};

const money = (minor, currency) => (minor == null ? "—" : formatMinor(minor, currency));

export function mount(root) {
  renderCrud(root, {
    title: "股息",
    service,
    loadAccounts: async () => { acc = await accountMap(); return accountOptions(); },
    loadProducts: async () => { prd = await productMap(); return productOptions(); },
    fields: [
      { key: "account_id", label: "帳戶", type: "account", required: true },
      { key: "product_id", label: "產品", type: "product", required: true },
      { key: "ex_date", label: "除息日", type: "date" },
      { key: "pay_date", label: "發放日", type: "date", required: true },
      { key: "per_share", label: "每股股息", type: "money", recordKey: "dividend_per_share_minor", currencyKey: "currency" },
      { key: "total", label: "股息總額", type: "money", recordKey: "total_amount_minor", currencyKey: "currency" },
      { key: "tax", label: "稅費／手續費", type: "money", recordKey: "tax_minor", currencyKey: "currency" },
      { key: "frequency", label: "發放週期", type: "frequency" },
      { key: "currency", label: "幣種", type: "currency", required: true },
      { key: "next_pay_date", label: "下次預計日", type: "date" },
      { key: "note", label: "備註", type: "text", fullWidth: true },
    ],
    columns: [
      { label: "帳戶", render: (r) => acc[r.account_id] || r.account_id },
      { label: "產品", render: (r) => prd[r.product_id] || r.product_id },
      { key: "pay_date", label: "發放日" },
      { label: "總額", render: (r) => money(r.total_amount_minor, r.currency) },
      { label: "稅費／費用", render: (r) => money(r.tax_minor, r.currency) },
      { label: "週期", render: (r) => labelOf(FREQUENCIES, r.frequency) },
      { key: "next_pay_date", label: "下次預計" },
    ],
  });
}
