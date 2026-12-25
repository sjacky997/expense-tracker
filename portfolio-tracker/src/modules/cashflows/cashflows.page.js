import { renderCrud } from "../../ui/crud.js";
import * as service from "./cashflows.service.js";
import { accountOptions, productOptions, accountMap, productMap } from "../shared/options.js";
import { labelOf, FLOW_TYPES, FREQUENCIES } from "../../core/constants.js";
import { formatMinor } from "../../core/money.js";

let acc = {};
let prd = {};

const money = (minor, currency) => (minor == null ? "—" : formatMinor(minor, currency));

export function mount(root) {
  renderCrud(root, {
    title: "現金流",
    service,
    loadAccounts: async () => { acc = await accountMap(); return accountOptions(); },
    loadProducts: async () => { prd = await productMap(); return productOptions(); },
    fields: [
      { key: "account_id", label: "帳戶", type: "account", required: true },
      { key: "product_id", label: "產品", type: "product", required: true },
      { key: "flow_type", label: "現金流型別", type: "flow_type", required: true },
      { key: "start_date", label: "起息日", type: "date" },
      { key: "maturity_date", label: "到期日", type: "date" },
      { key: "principal", label: "本金", type: "money", recordKey: "principal_minor", currencyKey: "currency" },
      { key: "rate", label: "利率／票息 (%)", type: "number" },
      { key: "coupon", label: "每期票息／利息", type: "money", recordKey: "coupon_minor", currencyKey: "currency" },
      { key: "frequency", label: "付息週期", type: "frequency" },
      { key: "tax", label: "稅", type: "money", recordKey: "tax_minor", currencyKey: "currency" },
      { key: "currency", label: "幣種", type: "currency", required: true },
      { key: "note", label: "備註", type: "text", fullWidth: true },
    ],
    columns: [
      { label: "帳戶", render: (r) => acc[r.account_id] || r.account_id },
      { label: "產品", render: (r) => prd[r.product_id] || r.product_id },
      { label: "型別", render: (r) => labelOf(FLOW_TYPES, r.flow_type) },
      { key: "start_date", label: "起息日" },
      { key: "maturity_date", label: "到期日" },
      { label: "本金", render: (r) => money(r.principal_minor, r.currency) },
      { key: "rate", label: "利率%" },
      { label: "票息／利息", render: (r) => money(r.coupon_minor, r.currency) },
      { label: "週期", render: (r) => labelOf(FREQUENCIES, r.frequency) },
      { key: "currency", label: "幣種" },
    ],
  });
}
