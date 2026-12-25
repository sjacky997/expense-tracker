// 匯出試算表用 CSV：金額換算回主單位，欄名對齊 samples/*.csv。
import { toCSV } from "../../core/csv.js";
import { toMajor, decimalsFor } from "../../core/money.js";

function moneyCell(minor, currency) {
  if (minor == null || minor === "") return "";
  const major = toMajor(Number(minor), currency);
  return major.toFixed(decimalsFor(currency));
}

const cell = (v) => (v == null ? "" : v);

export const CSV_SPECS = {
  accounts: {
    file: "accounts",
    headers: ["account_id", "broker_name", "account_type", "currency", "note"],
    row: (r) => [r.id, r.broker_name, r.account_type, r.currency, cell(r.note)],
  },
  products: {
    file: "products",
    headers: ["product_id", "product_type", "code", "name", "sector", "market", "currency", "note"],
    row: (r) => [r.id, r.product_type, r.code, r.name, cell(r.sector), cell(r.market), r.currency, cell(r.note)],
  },
  transactions: {
    file: "transactions",
    headers: ["transaction_id", "account_id", "product_id", "type", "trade_date", "price", "quantity", "fee", "tax", "currency", "note"],
    row: (r) => [
      r.id, r.account_id, r.product_id, r.type, r.trade_date,
      moneyCell(r.price_minor, r.currency),
      cell(r.quantity),
      moneyCell(r.fee_minor, r.currency),
      moneyCell(r.tax_minor, r.currency),
      r.currency,
      cell(r.note),
    ],
  },
  dividends: {
    file: "dividends",
    headers: ["dividend_id", "account_id", "product_id", "ex_date", "pay_date", "dividend_per_share", "total_amount", "tax", "frequency", "currency", "next_pay_date", "note"],
    row: (r) => [
      r.id, r.account_id, r.product_id, cell(r.ex_date), r.pay_date,
      moneyCell(r.dividend_per_share_minor, r.currency),
      moneyCell(r.total_amount_minor, r.currency),
      moneyCell(r.tax_minor, r.currency),
      cell(r.frequency), r.currency, cell(r.next_pay_date), cell(r.note),
    ],
  },
  cashflows: {
    file: "cashflows",
    headers: ["cashflow_id", "account_id", "product_id", "flow_type", "start_date", "maturity_date", "principal", "rate", "coupon", "frequency", "tax", "currency", "note"],
    row: (r) => [
      r.id, r.account_id, r.product_id, r.flow_type, cell(r.start_date), cell(r.maturity_date),
      moneyCell(r.principal_minor, r.currency),
      cell(r.rate),
      moneyCell(r.coupon_minor, r.currency),
      cell(r.frequency),
      moneyCell(r.tax_minor, r.currency),
      r.currency,
      cell(r.note),
    ],
  },
};

// 加 UTF-8 BOM，避免 WPS／Excel 開啟中文亂碼。
export function buildCSV(store, records) {
  const spec = CSV_SPECS[store];
  if (!spec) throw new Error(`未知的 CSV 匯出類型：${store}`);
  const rows = [spec.headers, ...records.map(spec.row)];
  return "\uFEFF" + toCSV(rows);
}

export function csvFileName(store) {
  const spec = CSV_SPECS[store];
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
  return `portfolio-${spec.file}-${stamp}.csv`;
}
